import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/require-api-auth";
import { isSharedLayoutId, readDeviceLayouts, sanitizeEntries, saveDeviceLayout } from "@/lib/device-layouts-server";

export const dynamic = "force-dynamic";

/** Disposizione condivisa di una dashboard (?id=shared-<dashboard>), con le posizioni delle card. */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id");
  if (!isSharedLayoutId(id)) return NextResponse.json({ error: "Disposizione non valida." }, { status: 400 });
  const found = (await readDeviceLayouts()).find((d) => d.id === id);
  if (!found) return NextResponse.json({ error: "Disposizione non trovata." }, { status: 404 });
  return NextResponse.json({ device: found });
}

/** Salva la disposizione di una dashboard: posizioni delle card e misura della tela su cui sono state fatte. */
export async function PUT(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON non valido." }, { status: 400 });
  }
  if (!isSharedLayoutId(body.id)) return NextResponse.json({ error: "Disposizione non valida." }, { status: 400 });
  const entries = sanitizeEntries(body.entries);
  if (!entries) return NextResponse.json({ error: "Disposizione non valida." }, { status: 400 });
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(20000, Math.round(v))) : 0);
  const updatedAt = new Date().toISOString();
  await saveDeviceLayout({
    id: body.id,
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 60) : "Disposizione condivisa",
    width: num(body.width),
    height: num(body.height),
    dashboardId: typeof body.dashboardId === "string" ? body.dashboardId.slice(0, 64) : "",
    updatedAt,
    entries,
  });
  return NextResponse.json({ ok: true, updatedAt });
}
