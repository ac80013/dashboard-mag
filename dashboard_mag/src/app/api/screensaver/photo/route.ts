import { NextResponse } from "next/server";
import { createReadStream } from "node:fs";
import { readFile, stat, unlink } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import sharp from "sharp";
import { requireApiAuthOrUpload } from "@/lib/require-api-auth";
import { getScreensaverPhotoDir, isSafePhotoName, isVideoName, videoContentType } from "@/lib/screensaver-folder";
import { lightVideoPath, videoPoster } from "@/lib/screensaver-video";

export const dynamic = "force-dynamic";

const MAX_SIZE = 1920;

/** Video: risposta a flusso con supporto agli intervalli (Range), necessario per la riproduzione nel browser. */
async function serveVideo(request: Request, file: string, contentType: string): Promise<Response> {
  const { size, mtimeMs } = await stat(file);
  const range = request.headers.get("range");
  const baseHeaders = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    // L'indirizzo cambia quando cambia il file: il browser può tenerlo e riusarlo senza riscaricarlo.
    "Cache-Control": "private, max-age=2592000, immutable",
    ETag: `"${size.toString(36)}-${Math.round(mtimeMs).toString(36)}"`,
  };
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (match[1] === "" && match[2] === "")) {
    const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
    return new Response(stream, { status: 200, headers: { ...baseHeaders, "Content-Length": String(size) } });
  }
  let start: number;
  let end: number;
  if (match[1] === "") {
    // ultimi N byte
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return new Response(null, { status: 416, headers: { ...baseHeaders, "Content-Range": `bytes */${size}` } });
  }
  const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
  return new Response(stream, {
    status: 206,
    headers: { ...baseHeaders, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
  });
}

/** Restituisce una foto della cartella, ridimensionata per il tablet (parametro w = lato massimo). */
export async function GET(request: Request) {
  const denied = await requireApiAuthOrUpload(request);
  if (denied) return denied;
  const url = new URL(request.url);
  const name = url.searchParams.get("name");
  if (!isSafePhotoName(name)) {
    return NextResponse.json({ error: "Nome file non valido." }, { status: 400 });
  }
  const requested = Number(url.searchParams.get("w"));
  const side = Number.isFinite(requested) && requested >= 64 ? Math.min(Math.round(requested), MAX_SIZE) : MAX_SIZE;
  try {
    if (isVideoName(name) && requested >= 64) {
      // Miniatura di un video: un fotogramma fermo, mai il video.
      const { mtimeMs } = await stat(path.join(getScreensaverPhotoDir(), name));
      const poster = await videoPoster(name, Math.round(mtimeMs));
      if (!poster) return NextResponse.json({ error: "Anteprima non disponibile." }, { status: 404 });
      return new NextResponse(new Uint8Array(await readFile(poster)), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
      });
    }
    if (isVideoName(name)) {
      const version = Number(url.searchParams.get("v"));
      if (url.searchParams.get("light") === "1" && Number.isSafeInteger(version)) {
        const light = lightVideoPath(name, version);
        if (await stat(light).then(() => true, () => false)) return await serveVideo(request, light, "video/mp4");
      }
      return await serveVideo(request, path.join(getScreensaverPhotoDir(), name), videoContentType(name));
    }
    const buffer = await readFile(path.join(getScreensaverPhotoDir(), name));
    const isGif = name.toLowerCase().endsWith(".gif");
    if (isGif && side === MAX_SIZE) {
      return new NextResponse(new Uint8Array(buffer), {
        headers: { "Content-Type": "image/gif", "Cache-Control": "public, max-age=86400" },
      });
    }
    const out = await sharp(buffer, { animated: false })
      .rotate()
      .resize(side, side, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: side >= 1200 ? 85 : 75 })
      .toBuffer();
    return new NextResponse(new Uint8Array(out), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return NextResponse.json({ error: "Foto non trovata." }, { status: 404 });
    }
    return NextResponse.json({ error: "Impossibile leggere la foto." }, { status: 500 });
  }
}

/** Elimina una foto dalla cartella. */
export async function DELETE(request: Request) {
  const denied = await requireApiAuthOrUpload(request);
  if (denied) return denied;
  // Senza PIN: il cliente può gestire le foto del salvaschermo dalla pagina Personalizza.
  const name = new URL(request.url).searchParams.get("name");
  if (!isSafePhotoName(name)) {
    return NextResponse.json({ error: "Nome file non valido." }, { status: 400 });
  }
  try {
    await unlink(path.join(getScreensaverPhotoDir(), name));
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return NextResponse.json({ ok: true });
    return NextResponse.json({ error: "Impossibile eliminare la foto." }, { status: 500 });
  }
}
