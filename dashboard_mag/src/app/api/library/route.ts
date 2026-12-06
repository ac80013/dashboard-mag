import { NextResponse } from "next/server";
import { access, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { requireApiAuth } from "@/lib/require-api-auth";
import { requireOwner } from "@/lib/owner-pin";
import {
  getImageLibraryDir,
  hasImageExtension,
  IMAGE_LIBRARY_MAX_BYTES,
  isSafeImageName,
  libraryImageUrl,
  looksLikeSvg,
  sanitizeImageName,
} from "@/lib/image-library";

export const dynamic = "force-dynamic";

export type LibraryImageInfo = { name: string; size: number; version: number; url: string };

/** Elenco delle immagini della libreria. */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const dir = getImageLibraryDir();
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const images: LibraryImageInfo[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !isSafeImageName(entry.name)) continue;
      try {
        const st = await stat(path.join(dir, entry.name));
        images.push({ name: entry.name, size: st.size, version: Math.round(st.mtimeMs), url: libraryImageUrl(entry.name) });
      } catch {
        // file sparito
      }
    }
    images.sort((a, b) => a.name.localeCompare(b.name, "it"));
    return NextResponse.json({ images, dir }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return NextResponse.json({ images: [], dir });
    return NextResponse.json({ error: "Impossibile leggere la libreria.", images: [], dir }, { status: 500 });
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

/** Carica una o più immagini (campo "file"). Si accettano PNG, JPG, GIF, WebP, AVIF e SVG, anche animati. */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const locked = requireOwner(request);
  if (locked) return locked;
  const dir = getImageLibraryDir();
  try {
    const form = await request.formData();
    const files = form.getAll("file").filter((f): f is File => f instanceof File);
    if (files.length === 0) return NextResponse.json({ error: "Nessun file selezionato." }, { status: 400 });
    await mkdir(dir, { recursive: true });
    const saved: string[] = [];
    for (const file of files) {
      if (!hasImageExtension(file.name)) {
        return NextResponse.json({ error: `"${file.name}": sono ammessi PNG, JPG, GIF, WebP, AVIF e SVG.` }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.byteLength > IMAGE_LIBRARY_MAX_BYTES) {
        return NextResponse.json({ error: `"${file.name}": file troppo grande (massimo 20 MB).` }, { status: 400 });
      }
      const isSvg = path.extname(file.name).toLowerCase() === ".svg";
      if (isSvg) {
        if (!looksLikeSvg(bytes)) return NextResponse.json({ error: `"${file.name}": non è un SVG valido.` }, { status: 400 });
      } else {
        try {
          await sharp(bytes).metadata();
        } catch {
          return NextResponse.json({ error: `"${file.name}": non è un'immagine valida.` }, { status: 400 });
        }
      }
      let name = sanitizeImageName(file.name);
      if (await exists(path.join(dir, name))) {
        const ext = path.extname(name);
        name = `${name.slice(0, name.length - ext.length)}-${Date.now().toString(36)}${ext}`;
      }
      await writeFile(path.join(dir, name), bytes);
      saved.push(name);
    }
    return NextResponse.json({ ok: true, saved });
  } catch (error) {
    console.error("[library] caricamento non riuscito:", error);
    return NextResponse.json({ error: "Caricamento non riuscito. Controlla che la cartella sia scrivibile." }, { status: 500 });
  }
}
