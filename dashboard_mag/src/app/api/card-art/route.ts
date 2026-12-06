import { NextResponse } from "next/server";
import { mkdir, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { requireApiAuth } from "@/lib/require-api-auth";
import { requireOwner } from "@/lib/owner-pin";
import { CARD_ART_EXTENSIONS, CARD_ART_MAX_BYTES, getCardArtDefaultDir, getCardArtDir, parseCardArtFile } from "@/lib/card-art-dir";
import { cardArtFileStem, isCardArtKind, isCardArtState, type CardArtLibrary } from "@/lib/card-art";

export const dynamic = "force-dynamic";

const MAX_SIDE = 1600;

/** Libreria: tipo → stato → indirizzo dell'immagine (con la data del file, così il tablet la ricarica quando cambia). */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const library: CardArtLibrary = {};
  // Prima le immagini predefinite dell'add-on, poi quelle caricate (che le sostituiscono).
  for (const dir of [getCardArtDefaultDir(), getCardArtDir()]) {
    let names: string[] = [];
    try {
      names = await readdir(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      const parsed = parseCardArtFile(name);
      if (!parsed) continue;
      let version = 0;
      try {
        version = Math.round((await stat(path.join(dir, name))).mtimeMs);
      } catch {
        continue;
      }
      (library[parsed.kind] ??= {})[parsed.state] = `/api/card-art/file?name=${encodeURIComponent(name)}&v=${version}`;
    }
  }
  return NextResponse.json({ library });
}

/** Carica (o sostituisce) l'immagine di un tipo e stato. Solo con il PIN del proprietario. */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const ownerDenied = await requireOwner(request);
  if (ownerDenied) return ownerDenied;
  try {
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "");
    const state = String(form.get("state") ?? "");
    const file = form.get("file");
    if (!isCardArtKind(kind) || !isCardArtState(kind, state)) {
      return NextResponse.json({ error: "Tipo o stato non valido." }, { status: 400 });
    }
    if (!(file instanceof File)) return NextResponse.json({ error: "Nessun file." }, { status: 400 });
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength > CARD_ART_MAX_BYTES) {
      return NextResponse.json({ error: "File troppo grande (max 12 MB)." }, { status: 400 });
    }
    let output: Buffer;
    try {
      output = await sharp(Buffer.from(bytes)).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
    } catch {
      return NextResponse.json({ error: "Immagine non valida." }, { status: 400 });
    }
    const dir = getCardArtDir();
    await mkdir(dir, { recursive: true });
    const stem = cardArtFileStem(kind, state);
    // Un solo file per tipo e stato: toglie le versioni con altra estensione.
    for (const ext of CARD_ART_EXTENSIONS) {
      await unlink(path.join(dir, `${stem}${ext}`)).catch(() => {});
    }
    await writeFile(path.join(dir, `${stem}.webp`), output);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Caricamento non riuscito." }, { status: 500 });
  }
}

/** Toglie l'immagine di un tipo e stato. */
export async function DELETE(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const ownerDenied = await requireOwner(request);
  if (ownerDenied) return ownerDenied;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!isCardArtKind(kind) || !isCardArtState(kind, state)) {
    return NextResponse.json({ error: "Tipo o stato non valido." }, { status: 400 });
  }
  const dir = getCardArtDir();
  const stem = cardArtFileStem(kind, state);
  for (const ext of CARD_ART_EXTENSIONS) {
    await unlink(path.join(dir, `${stem}${ext}`)).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
