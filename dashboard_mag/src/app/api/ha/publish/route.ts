import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/require-api-auth";
import { requireOwner } from "@/lib/owner-pin";
import { HaCommandError } from "@/lib/ha/lovelace-ws";
import {
  buildContext,
  listPublished,
  publishToHa,
  readCardState,
  dataDir,
  unpublishFromHa,
} from "@/lib/ha/publish-dashboard";

export const dynamic = "force-dynamic";

function errorResponse(err: unknown) {
  if (err instanceof HaCommandError) {
    const code = err.code === "unauthorized" || err.code === "not_allowed" ? "ha_unauthorized" : err.code === "no_mount" ? "no_mount" : "ha_error";
    return NextResponse.json({ error: err.message, code }, { status: code === "ha_error" ? 502 : 409 });
  }
  const message = err instanceof Error ? err.message : "Errore";
  return NextResponse.json({ error: message, code: "ha_error" }, { status: 502 });
}

/** GET /api/ha/publish – elenco delle dashboard e se sono già tra le Plance. */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  try {
    const dashboards = await prisma.dashboard.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
    const ctx = await buildContext();
    if (!ctx) return NextResponse.json({ available: false, items: [], card: "unknown" });
    const { items, reachable } = await listPublished(ctx, dashboards);
    return NextResponse.json({ available: true, reachable, card: readCardState(dataDir()), items });
  } catch (err) {
    return errorResponse(err);
  }
}

async function readDashboardId(request: Request): Promise<string | null> {
  const body = (await request.json().catch(() => null)) as { dashboardId?: unknown } | null;
  return typeof body?.dashboardId === "string" && body.dashboardId ? body.dashboardId : null;
}

/** POST /api/ha/publish – crea o aggiorna la plancia. Richiede lo sblocco della modalità cliente. */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const locked = requireOwner(request);
  if (locked) return locked;
  const dashboardId = await readDashboardId(request);
  if (!dashboardId) return NextResponse.json({ error: "Dashboard mancante" }, { status: 400 });
  try {
    const dashboard = await prisma.dashboard.findUnique({ where: { id: dashboardId }, select: { id: true, name: true } });
    if (!dashboard) return NextResponse.json({ error: "Dashboard non trovata" }, { status: 404 });
    const ctx = await buildContext();
    if (!ctx) return NextResponse.json({ error: "Disponibile solo dentro l'add-on", code: "not_addon" }, { status: 409 });
    const result = await publishToHa(ctx, dashboard);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[POST /api/ha/publish]", err instanceof Error ? err.message : err);
    return errorResponse(err);
  }
}

/** DELETE /api/ha/publish – toglie la plancia da Home Assistant (la dashboard resta qui). */
export async function DELETE(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const locked = requireOwner(request);
  if (locked) return locked;
  const dashboardId = await readDashboardId(request);
  if (!dashboardId) return NextResponse.json({ error: "Dashboard mancante" }, { status: 400 });
  try {
    const ctx = await buildContext();
    if (!ctx) return NextResponse.json({ error: "Disponibile solo dentro l'add-on", code: "not_addon" }, { status: 409 });
    await unpublishFromHa(ctx, dashboardId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/ha/publish]", err instanceof Error ? err.message : err);
    return errorResponse(err);
  }
}
