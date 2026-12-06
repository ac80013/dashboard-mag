import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/require-api-auth";
import { requireOwner } from "@/lib/owner-pin";
import { readHousePlan, writeHousePlan } from "@/lib/house-plan-store";

export const dynamic = "force-dynamic";

/** GET /api/house-plan – piantina 3D della casa (vuota se non è mai stata creata). */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  return NextResponse.json(await readHousePlan(), { headers: { "Cache-Control": "no-store" } });
}

/** PUT /api/house-plan – salva la piantina. */
export async function PUT(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const locked = requireOwner(request);
  if (locked) return locked;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    return NextResponse.json(await writeHousePlan(body));
  } catch (err) {
    console.error("[PUT /api/house-plan]", err);
    return NextResponse.json({ error: "Salvataggio non riuscito" }, { status: 500 });
  }
}
