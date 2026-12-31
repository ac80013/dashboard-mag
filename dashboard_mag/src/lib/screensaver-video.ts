import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import os from "node:os";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { getScreensaverPhotoDir, isVideoName } from "@/lib/screensaver-folder";

/**
 * Copie leggere dei video del salvaschermo.
 *
 * I video del telefono (MOV in HEVC, 15-20 Mbit/s, anche in HDR) sono troppo pesanti per i tablet da parete: vanno a
 * scatti, si bloccano e la pagina si ricarica. Per ogni video si prepara una copia più piccola (H.264, lato massimo
 * 1280, senza audio) nella cartella dati dell'add-on. Gli originali non si toccano mai.
 * Si converte un video alla volta, a bassa priorità. Senza ffmpeg o se una conversione non riesce si usa l'originale.
 */

/** Cambiandolo si rifanno tutte le copie (serve se cambiano le impostazioni di conversione). */
const PRESET = "v1";
const MAX_SIDE = 1280;
const CONVERT_TIMEOUT_MS = 10 * 60 * 1000;

/** ready = copia pronta; pending = in preparazione; original = si usa l'originale. */
export type LightState = "ready" | "pending" | "original";

type Job = { name: string; version: number };

const queue: Job[] = [];
const failed = new Set<string>();
let running: string | null = null;
let ffmpegMissing = false;

export function getLightVideoDir(): string {
  const fromEnv = process.env.SCREENSAVER_LIGHT_DIR?.trim();
  if (fromEnv) return fromEnv;
  const uploads = process.env.UPLOAD_DIR?.trim();
  return uploads ? path.join(path.dirname(uploads), "screensaver-light") : path.join(process.cwd(), "data", "screensaver-light");
}

/** Nome della copia: dipende dal file, dalla sua data e dalle impostazioni, quindi un video sostituito si rifà. */
export function lightVideoFileName(name: string, version: number): string {
  return `${createHash("sha1").update(`${PRESET}|${name}|${version}`).digest("hex")}.mp4`;
}

export function lightVideoPath(name: string, version: number): string {
  return path.join(getLightVideoDir(), lightVideoFileName(name, version));
}

/** Fotogramma fermo di un video, per l'elenco dei file: sta accanto alla copia leggera. */
export function videoPosterFileName(name: string, version: number): string {
  return lightVideoFileName(name, version).replace(/\.mp4$/, ".jpg");
}

/** Argomenti di ffmpeg per il fotogramma, preso all'istante `at` (secondi). */
export function videoPosterArgs(input: string, output: string, at: number): string[] {
  return [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
    "-ss", String(at), "-i", input,
    "-map", "0:v:0", "-frames:v", "1", "-vf", "scale=w='min(480,iw)':h=-2",
    "-c:v", "mjpeg", "-q:v", "5", "-f", "image2",
    output,
  ];
}

/** Argomenti di ffmpeg. `toneMap`: i video HDR dell'iPhone vanno riportati ai colori normali, se ffmpeg lo sa fare. */
export function lightVideoArgs(input: string, output: string, toneMap: boolean): string[] {
  const scale =
    `scale=w='min(${MAX_SIDE},iw)':h='min(${MAX_SIDE},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`;
  const colors = "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,";
  return [
    "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
    "-i", input,
    "-map", "0:v:0", "-an", "-sn", "-dn", "-map_metadata", "-1",
    "-vf", `${scale},${toneMap ? colors : ""}fps=30,format=yuv420p`,
    "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-crf", "25", "-maxrate", "3M", "-bufsize", "6M",
    "-threads", "2", "-movflags", "+faststart", "-f", "mp4",
    output,
  ];
}

type RunResult = { ok: boolean; missing: boolean; output: string };

function run(command: string, args: string[]): Promise<RunResult> {
  return new Promise((resolve) => {
    let output = "";
    let done = false;
    const finish = (result: RunResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(result);
    };
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => child.kill("SIGKILL"), CONVERT_TIMEOUT_MS);
    const keep = (chunk: Buffer) => {
      if (output.length < 4000) output += chunk.toString();
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    child.on("error", (error: NodeJS.ErrnoException) => finish({ ok: false, missing: error.code === "ENOENT", output: error.message }));
    child.on("close", (code) => finish({ ok: code === 0, missing: false, output }));
    if (child.pid) {
      try {
        // La casa viene prima: la conversione prende solo il processore che avanza.
        os.setPriority(child.pid, 15);
      } catch {
        // facoltativo
      }
    }
  });
}

async function isHdr(input: string): Promise<boolean> {
  const probe = await run("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer", "-of", "csv=p=0", input,
  ]);
  return probe.ok && /arib-std-b67|smpte2084/.test(probe.output);
}

async function convert(job: Job): Promise<void> {
  const input = path.join(getScreensaverPhotoDir(), job.name);
  const target = lightVideoPath(job.name, job.version);
  const partial = `${target}.part`;
  await mkdir(getLightVideoDir(), { recursive: true });
  const hdr = await isHdr(input);
  let result = await run("ffmpeg", lightVideoArgs(input, partial, hdr));
  // Alcuni ffmpeg non hanno il filtro per l'HDR: meglio colori un po' spenti che un tablet bloccato.
  if (!result.ok && hdr && !result.missing) result = await run("ffmpeg", lightVideoArgs(input, partial, false));
  if (result.missing) {
    ffmpegMissing = true;
    queue.length = 0;
    console.warn("[screensaver] ffmpeg non c'è: si usano i video originali. Serve il Dockerfile della versione 3.7.6.");
    return;
  }
  if (!result.ok) {
    failed.add(lightVideoFileName(job.name, job.version));
    await unlink(partial).catch(() => undefined);
    console.warn(`[screensaver] copia leggera non riuscita per "${job.name}": ${result.output.trim().slice(0, 300)}`);
    return;
  }
  await rename(partial, target);
  const [before, after] = await Promise.all([stat(input).catch(() => null), stat(target)]);
  const mb = (bytes: number) => (bytes / 1e6).toFixed(1);
  console.log(`[screensaver] copia leggera pronta: ${job.name} (${before ? mb(before.size) : "?"} → ${mb(after.size)} MB)`);
}

async function work(): Promise<void> {
  if (running) return;
  for (let job = queue.shift(); job; job = queue.shift()) {
    running = lightVideoFileName(job.name, job.version);
    try {
      await convert(job);
    } catch (error) {
      failed.add(running);
      console.warn(`[screensaver] copia leggera non riuscita per "${job.name}":`, error);
    } finally {
      running = null;
    }
  }
}

let posters: Promise<unknown> = Promise.resolve();

/**
 * File con il fotogramma fermo del video, preparato la prima volta che serve; null se non si riesce.
 * L'elenco non deve mai caricare i video per farne vedere l'anteprima: con una decina di filmati del telefono
 * aperti insieme i tablet da parete si bloccano. Uno alla volta: aprendo la pagina se ne chiedono tanti insieme.
 */
export function videoPoster(name: string, version: number): Promise<string | null> {
  const make = async (): Promise<string | null> => {
    const target = path.join(getLightVideoDir(), videoPosterFileName(name, version));
    const there = (file: string) => stat(file).then((s) => s.size > 0, () => false);
    if (await there(target)) return target;
    if (ffmpegMissing) return null;
    const light = lightVideoPath(name, version);
    const input = (await there(light)) ? light : path.join(getScreensaverPhotoDir(), name);
    const partial = `${target}.part`;
    await mkdir(getLightVideoDir(), { recursive: true });
    // Il primo istante spesso è nero; i filmati più corti di mezzo secondo si prendono dall'inizio.
    for (const at of [0.5, 0]) {
      const result = await run("ffmpeg", videoPosterArgs(input, partial, at));
      if (result.missing) return null;
      if (result.ok && (await there(partial))) {
        await rename(partial, target);
        return target;
      }
    }
    await unlink(partial).catch(() => undefined);
    return null;
  };
  const job = posters.then(make).catch(() => null);
  posters = job;
  return job;
}

/** Toglie le copie di video che non ci sono più (o sostituiti). */
async function prune(existing: string[], wanted: Set<string>): Promise<void> {
  for (const file of existing) {
    if (wanted.has(file) || (running && file.startsWith(running))) continue;
    await unlink(path.join(getLightVideoDir(), file)).catch(() => undefined);
  }
}

/**
 * Stato della copia leggera di ogni video dell'elenco; quelle che mancano si mettono in coda.
 * `items` deve essere l'elenco completo della cartella: le copie degli altri file si cancellano.
 */
export async function syncLightVideos(items: { name: string; version: number }[]): Promise<Map<string, LightState>> {
  const states = new Map<string, LightState>();
  const existing = await readdir(getLightVideoDir()).catch(() => [] as string[]);
  const ready = new Set(existing);
  const wanted = new Set<string>();
  for (const item of items) {
    if (!isVideoName(item.name)) continue;
    const file = lightVideoFileName(item.name, item.version);
    wanted.add(file);
    wanted.add(videoPosterFileName(item.name, item.version));
    if (ready.has(file)) {
      states.set(item.name, "ready");
    } else if (ffmpegMissing || failed.has(file)) {
      states.set(item.name, "original");
    } else {
      states.set(item.name, "pending");
      if (running !== file && !queue.some((j) => j.name === item.name && j.version === item.version)) {
        queue.push({ name: item.name, version: item.version });
      }
    }
  }
  await prune(existing, wanted);
  if (queue.length > 0) void work();
  return states;
}
