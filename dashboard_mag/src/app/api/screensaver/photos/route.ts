import { NextResponse } from "next/server";
import { mkdir, readdir, stat, writeFile, access } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { requireApiAuthOrUpload } from "@/lib/require-api-auth";
import {
  getScreensaverPhotoDir,
  hasMediaExtension,
  isSafePhotoName,
  isVideoName,
  mediaKind,
  sanitizePhotoName,
  SCREENSAVER_PHOTO_MAX_BYTES,
  SCREENSAVER_VIDEO_MAX_BYTES,
  type ScreensaverMediaKind,
} from "@/lib/screensaver-folder";
import { syncLightVideos, type LightState } from "@/lib/screensaver-video";

export const dynamic = "force-dynamic";

export type ScreensaverPhotoInfo = { name: string; size: number; version: number; kind: ScreensaverMediaKind; light?: LightState };

/** Elenco delle foto nella cartella del salvaschermo. */
export async function GET(request: Request) {
  const denied = await requireApiAuthOrUpload(request);
  if (denied) return denied;
  const dir = getScreensaverPhotoDir();
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const photos: ScreensaverPhotoInfo[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !isSafePhotoName(entry.name)) continue;
      try {
        const st = await stat(path.join(dir, entry.name));
        photos.push({ name: entry.name, size: st.size, version: Math.round(st.mtimeMs), kind: mediaKind(entry.name) });
      } catch {
        // file sparito nel frattempo
      }
    }
    // Copie leggere dei video: quelle che mancano si preparano in sottofondo.
    const light = await syncLightVideos(photos).catch(() => new Map<string, LightState>());
    for (const photo of photos) {
      if (photo.kind === "video") photo.light = light.get(photo.name) ?? "original";
    }
    photos.sort((a, b) => a.name.localeCompare(b.name, "it"));
    return NextResponse.json({ photos, dir }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return NextResponse.json({ photos: [], dir }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Impossibile leggere la cartella delle foto.", photos: [], dir }, { status: 500 });
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** Carica una o più foto nella cartella (campo "file"). */
export async function POST(request: Request) {
  const denied = await requireApiAuthOrUpload(request);
  if (denied) return denied;
  // Senza PIN: il cliente può gestire le foto del salvaschermo dalla pagina Personalizza.
  const dir = getScreensaverPhotoDir();
  try {
    const form = await request.formData();
    const files = form.getAll("file").filter((f): f is File => f instanceof File);
    if (files.length === 0) {
      return NextResponse.json({ error: "Nessun file selezionato." }, { status: 400 });
    }
    await mkdir(dir, { recursive: true });
    const saved: string[] = [];
    for (const file of files) {
      if (!hasMediaExtension(file.name)) {
        return NextResponse.json({ error: `"${file.name}": sono ammessi JPG, PNG, WebP, GIF, MP4, WebM e MOV.` }, { status: 400 });
      }
      const video = isVideoName(file.name);
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.byteLength > (video ? SCREENSAVER_VIDEO_MAX_BYTES : SCREENSAVER_PHOTO_MAX_BYTES)) {
        return NextResponse.json(
          { error: `"${file.name}": file troppo grande (massimo ${video ? "150" : "25"} MB). Per i file più grandi usa la cartella condivisa.` },
          { status: 400 }
        );
      }
      if (!video) {
        try {
          await sharp(bytes).metadata();
        } catch {
          return NextResponse.json({ error: `"${file.name}": non è un'immagine valida.` }, { status: 400 });
        }
      }
      let name = sanitizePhotoName(file.name);
      if (await exists(path.join(dir, name))) {
        const ext = path.extname(name);
        name = `${name.slice(0, name.length - ext.length)}-${Date.now().toString(36)}${ext}`;
      }
      await writeFile(path.join(dir, name), bytes);
      saved.push(name);
    }
    return NextResponse.json({ ok: true, saved });
  } catch (error) {
    console.error("[screensaver] caricamento foto non riuscito:", error);
    return NextResponse.json({ error: "Caricamento non riuscito. Controlla che la cartella sia scrivibile." }, { status: 500 });
  }
}
