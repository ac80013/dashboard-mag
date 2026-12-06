import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/require-api-auth";

const MAX_BYTES = 4000;

/**
 * POST /api/screen-diag – misure dello schermo mandate dal riquadro dentro Home Assistant (solo numeri).
 * Vanno nel registro dell'add-on, riga «[screen-diag]», per capire cosa vede il tablet a schermo intero.
 */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const text = await request.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ ok: false }, { status: 413 });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return NextResponse.json({ ok: false }, { status: 400 });
  // Riscritto da JSON: una riga sola, senza a-capo che arrivino da fuori.
  console.log("[screen-diag]", JSON.stringify(data));
  return NextResponse.json({ ok: true });
}
