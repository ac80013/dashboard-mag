import { NextResponse } from "next/server";
import { getHaConnection } from "@/lib/db";
import { getHistory } from "@/lib/ha/rest";
import { requireApiAuth } from "@/lib/require-api-auth";

const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/**
 * GET /api/ha/trash-history?entity_id=sensor.raccolta_rifiuti&days=28
 * Cambi di stato del sensore dei rifiuti: servono a ricavare la settimana tipo.
 * Risposta: { entries: [{ state, at }] } in ordine cronologico.
 */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  const entityId = searchParams.get("entity_id")?.trim() ?? "";
  if (!ENTITY_ID.test(entityId)) {
    return NextResponse.json({ error: "entity_id required" }, { status: 400 });
  }
  const requested = parseInt(searchParams.get("days") ?? "28", 10);
  const days = Math.min(60, Math.max(7, Number.isFinite(requested) ? requested : 28));

  const config = await getHaConnection();
  if (!config) {
    return NextResponse.json({ error: "No HA connection" }, { status: 400 });
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 86_400_000);
  try {
    const rows = await getHistory(config, [entityId], start.toISOString(), end.toISOString());
    // Il primo stato può essere quello "di partenza" con data di inizio finestra: non è un cambio vero.
    const entries = (rows[0] ?? [])
      .filter(
        (s) =>
          typeof s.state === "string" &&
          typeof s.last_changed === "string" &&
          new Date(s.last_changed).getTime() > start.getTime()
      )
      .map((s) => ({ state: s.state, at: s.last_changed }));
    return NextResponse.json({ entries });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch history" },
      { status: 500 }
    );
  }
}
