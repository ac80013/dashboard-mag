import { NextResponse } from "next/server";
import { boundMusicAssistant } from "@/lib/bound-integration";
import { callMaServer } from "@/lib/ma-server";
import { filterSpeakerList, isMusicGuestCommand, speakersAllowed } from "@/lib/music-guest-commands";
import { requireApiAuthOrMusic } from "@/lib/require-api-auth";
import { musicSession } from "@/lib/upload-session";

export const dynamic = "force-dynamic";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Comandi musicali per il telefono collegato dal QR. Indirizzo e chiave di Music Assistant sono solo quelli
 * del server: il telefono non li conosce e non può cambiarli. Solo i comandi di MUSIC_GUEST_COMMANDS.
 */
export async function POST(request: Request) {
  const denied = await requireApiAuthOrMusic(request);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const record = isRecord(body) ? body : null;
  if (!record || !isMusicGuestCommand(record.command)) {
    return NextResponse.json({ error: "Command not allowed" }, { status: 403 });
  }
  const bound = await boundMusicAssistant({ baseUrl: null, token: null });
  if (!bound.ok) return NextResponse.json({ error: bound.error }, { status: 400 });
  const { baseUrl, secret: token } = bound.target;
  const args = isRecord(record.args) ? record.args : {};
  // Dal QR: solo gli altoparlanti abilitati sul tablet. La dashboard autenticata non ha limiti.
  const allowed = musicSession(request)?.allowed ?? [];
  if (!speakersAllowed(args, allowed)) {
    return NextResponse.json({ error: "Altoparlante non abilitato" }, { status: 403 });
  }
  try {
    let data = await callMaServer(baseUrl, token, record.command, args, {});
    if (record.command === "players/all" || record.command === "player_queues/all") data = filterSpeakerList(data, allowed);
    return NextResponse.json(data as Record<string, unknown>, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const status = err && typeof err === "object" && "status" in err ? Number((err as { status?: number }).status) : 0;
    const message = err instanceof Error ? err.message : "Failed to reach Music Assistant";
    return NextResponse.json({ error: message }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
