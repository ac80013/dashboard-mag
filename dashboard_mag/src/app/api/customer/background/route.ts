import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/require-api-auth";
import { processImageUpload } from "@/lib/process-image-upload";

/**
 * Sfondo della dashboard di questo dispositivo, per la pagina «Personalizza».
 * Senza PIN (modalità cliente): cambia SOLO le immagini di sfondo, nient'altro della dashboard.
 *
 * ?id=<dashboard>&slot=both|light|dark   (POST carica, DELETE toglie)
 * ?id=<dashboard>&mode=same|split        (PUT: stessa immagine per chiaro e scuro, oppure separate)
 */

type Slot = "both" | "light" | "dark";

function dashboardIdOf(request: Request): string | null {
  const id = new URL(request.url).searchParams.get("id");
  return id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
}

function slotOf(request: Request): Slot {
  const slot = new URL(request.url).searchParams.get("slot");
  return slot === "light" || slot === "dark" ? slot : "both";
}

function fieldsFor(slot: Slot, url: string | null) {
  if (slot === "light") return { backgroundLight: url };
  if (slot === "dark") return { backgroundDark: url };
  return { background: url, backgroundLight: null, backgroundDark: null };
}

/** Carica l'immagine (campo «file») e la imposta come sfondo. */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const id = dashboardIdOf(request);
  if (!id) return NextResponse.json({ error: "Dashboard non valida." }, { status: 400 });
  const exists = await prisma.dashboard.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ error: "Dashboard non trovata." }, { status: 404 });

  const uploaded = await processImageUpload(request);
  if (!uploaded.ok) return uploaded;
  const { url } = (await uploaded.json()) as { url?: string };
  if (!url) return NextResponse.json({ error: "Caricamento non riuscito." }, { status: 500 });
  await prisma.dashboard.update({ where: { id }, data: fieldsFor(slotOf(request), url) });
  return NextResponse.json({ url });
}

/** Toglie lo sfondo. */
export async function DELETE(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const id = dashboardIdOf(request);
  if (!id) return NextResponse.json({ error: "Dashboard non valida." }, { status: 400 });
  try {
    await prisma.dashboard.update({ where: { id }, data: fieldsFor(slotOf(request), null) });
  } catch {
    return NextResponse.json({ error: "Dashboard non trovata." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

/** Stessa immagine per chiaro e scuro (same) oppure immagini separate (split). */
export async function PUT(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const id = dashboardIdOf(request);
  const mode = new URL(request.url).searchParams.get("mode");
  if (!id || (mode !== "same" && mode !== "split")) {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
  const current = await prisma.dashboard.findUnique({
    where: { id },
    select: { background: true, backgroundLight: true, backgroundDark: true },
  });
  if (!current) return NextResponse.json({ error: "Dashboard non trovata." }, { status: 404 });
  if (mode === "same") {
    const shared = current.backgroundLight || current.backgroundDark || current.background || null;
    await prisma.dashboard.update({ where: { id }, data: { background: shared, backgroundLight: null, backgroundDark: null } });
    return NextResponse.json({ background: shared, backgroundLight: null, backgroundDark: null });
  }
  const light = current.backgroundLight || current.background || null;
  await prisma.dashboard.update({ where: { id }, data: { background: null, backgroundLight: light } });
  return NextResponse.json({ background: null, backgroundLight: light, backgroundDark: current.backgroundDark ?? null });
}
