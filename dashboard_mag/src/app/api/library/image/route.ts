import { NextResponse } from "next/server";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { requireApiAuth } from "@/lib/require-api-auth";
import { requireOwner } from "@/lib/owner-pin";
import { getImageLibraryDir, imageContentType, isSafeImageName } from "@/lib/image-library";

export const dynamic = "force-dynamic";

/** Restituisce l'immagine così com'è (le GIF, WebP e SVG animati restano animati). */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const name = new URL(request.url).searchParams.get("name");
  if (!isSafeImageName(name)) return NextResponse.json({ error: "Nome file non valido." }, { status: 400 });
  try {
    const buffer = await readFile(path.join(getImageLibraryDir(), name));
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": imageContentType(name),
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return NextResponse.json({ error: "Immagine non trovata." }, { status: 404 });
    return NextResponse.json({ error: "Impossibile leggere l'immagine." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const locked = requireOwner(request);
  if (locked) return locked;
  const name = new URL(request.url).searchParams.get("name");
  if (!isSafeImageName(name)) return NextResponse.json({ error: "Nome file non valido." }, { status: 400 });
  try {
    await unlink(path.join(getImageLibraryDir(), name));
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return NextResponse.json({ ok: true });
    return NextResponse.json({ error: "Impossibile eliminare l'immagine." }, { status: 500 });
  }
}
