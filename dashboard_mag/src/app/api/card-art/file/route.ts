import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireApiAuth } from "@/lib/require-api-auth";
import { cardArtContentType, getCardArtDefaultDir, getCardArtDir, parseCardArtFile } from "@/lib/card-art-dir";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const name = new URL(request.url).searchParams.get("name") ?? "";
  if (!parseCardArtFile(name)) return new NextResponse("Not found", { status: 404 });
  try {
    const buffer = await readFile(path.join(getCardArtDir(), name)).catch(() => readFile(path.join(getCardArtDefaultDir(), name)));
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": cardArtContentType(name),
        "X-Content-Type-Options": "nosniff",
        // L'indirizzo contiene la data del file (v=...): quando cambia l'immagine cambia anche l'indirizzo.
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
