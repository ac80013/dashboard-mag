import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/require-api-auth";
import { requireOwner } from "@/lib/owner-pin";
import { buildBundle, parseBundle } from "@/lib/backup-bundle";
import { readHousePlan, writeHousePlan } from "@/lib/house-plan-store";

export const dynamic = "force-dynamic";

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

/** GET /api/backup – scarica dashboard, stanze, Energia e piantina in un file JSON. */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  try {
    const [dashboards, roomDashboards, energyDashboards, housePlan] = await Promise.all([
      prisma.dashboard.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.roomDashboard.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.energyDashboard.findMany({ orderBy: { createdAt: "asc" } }),
      readHousePlan(),
    ]);
    const bundle = buildBundle({ dashboards, roomDashboards, energyDashboards, housePlan });
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(bundle), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="dashboard-mag-${stamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/backup]", err);
    return NextResponse.json({ error: "Esportazione non riuscita" }, { status: 500 });
  }
}

/**
 * POST /api/backup – importa un file esportato. Le dashboard con lo stesso id vengono
 * sostituite, le altre restano. Richiede lo sblocco se la modalità cliente è attiva.
 */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const locked = requireOwner(request);
  if (locked) return locked;

  const text = await request.text();
  if (text.length > MAX_IMPORT_BYTES) {
    return NextResponse.json({ error: "File troppo grande" }, { status: 413 });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "File non valido" }, { status: 400 });
  }
  const parsed = parseBundle(raw);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { bundle } = parsed;

  try {
    await prisma.$transaction(async (tx) => {
      for (const { id, name, theme, ...rest } of bundle.dashboards) {
        const data = { ...rest, name: name ?? "Dashboard", ...(theme ? { theme } : {}) };
        await tx.dashboard.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
      for (const { areaId, ...data } of bundle.roomDashboards) {
        await tx.roomDashboard.upsert({ where: { areaId }, create: { areaId, ...data }, update: data });
      }
      for (const { id, ...data } of bundle.energyDashboards) {
        await tx.energyDashboard.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
    });
    if (bundle.housePlan) await writeHousePlan(bundle.housePlan);
  } catch (err) {
    console.error("[POST /api/backup]", err);
    return NextResponse.json({ error: "Importazione non riuscita" }, { status: 500 });
  }
  return NextResponse.json({
    ok: true,
    dashboards: bundle.dashboards.length,
    rooms: bundle.roomDashboards.length,
    energy: bundle.energyDashboards.length,
    housePlan: Boolean(bundle.housePlan),
  });
}
