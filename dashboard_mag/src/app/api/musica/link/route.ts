import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/require-api-auth";
import { signMusicSession, uploadEnabled } from "@/lib/upload-session";

export const dynamic = "force-dynamic";

/** Gettone per il QR della musica. Solo dalla dashboard già autenticata. */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  if (!uploadEnabled()) return NextResponse.json({ error: "Non disponibile" }, { status: 404 });
  // Altoparlanti abilitati sul tablet (id separati da virgola): il telefono vedrà solo quelli.
  const speakers = (new URL(request.url).searchParams.get("s") ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  return NextResponse.json({ token: signMusicSession(speakers) }, { headers: { "Cache-Control": "no-store" } });
}
