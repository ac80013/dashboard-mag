"use client";

/**
 * Disposizione condivisa delle card.
 *
 * Una sola disposizione per dashboard, salvata sul server: la stessa su ogni dispositivo e ogni account.
 * Le posizioni sono in pixel della «tela» di riferimento (vedi lib/screen-stage.ts), la cui misura si salva
 * insieme alle posizioni. Le card continuano a leggere e scrivere le loro chiavi `dashboard.floating*`
 * nel browser: qui si copiano da e verso il server.
 */

import { layoutStorageKey, readFloatingLayout, writeFloatingLayout } from "@/lib/floating-orientation-layout";
import { normalizeStage, stageFromViewport, type StageSize } from "@/lib/screen-stage";

export type SharedLayout = {
  updatedAt: string;
  /** Misura della tela per cui le posizioni sono state fatte; null se il server non la conosce (versione vecchia). */
  stage: StageSize | null;
  entries: Record<string, string>;
};

export type SharedLayoutResult =
  | { kind: "found"; layout: SharedLayout }
  | { kind: "none" }
  | { kind: "error" };

export type SyncAction =
  /** Sul server c'è una disposizione più recente: si sostituisce quella di questo dispositivo. */
  | { kind: "apply"; layout: SharedLayout }
  /** È già uguale a quella di questo dispositivo: si ricorda solo la data. */
  | { kind: "remember"; layout: SharedLayout }
  /** Sul server non c'è ancora niente: si pubblica quella di questo dispositivo. */
  | { kind: "seed" }
  | { kind: "wait" };

const KEY_PREFIX = "dashboard.floating";
const REVISION_PREFIX = "dashboard.sharedLayoutRevision.";
const STAGE_PREFIX = "dashboard.sharedLayoutStage.";

export function sharedLayoutId(dashboardId: string): string {
  return `shared-${dashboardId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 50)}`;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Chiavi delle posizioni delle card di questa dashboard. Il registro verticale/orizzontale
 * (`dashboard.floatingLayout.*`) e gli avvisi già visti restano di ogni dispositivo.
 */
export function isSharedKey(key: string, dashboardId: string): boolean {
  if (!dashboardId || !key.startsWith(KEY_PREFIX)) return false;
  if (key.startsWith("dashboard.floatingLayout.") || key.includes("Seen")) return false;
  return key.includes(dashboardId);
}

function localKeys(store: Storage, dashboardId: string): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && isSharedKey(key, dashboardId)) keys.push(key);
    }
  } catch {
    // ignore
  }
  return keys;
}

/** Le posizioni delle card di questa dashboard, così come sono nel browser. */
export function collectEntries(dashboardId: string): Record<string, string> {
  const out: Record<string, string> = {};
  const store = storage();
  if (!store) return out;
  for (const key of localKeys(store, dashboardId)) {
    try {
      const value = store.getItem(key);
      if (value != null) out[key] = value;
    } catch {
      // ignore
    }
  }
  return out;
}

export function sameEntries(a: Record<string, string>, b: Record<string, string>): boolean {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every((key) => b[key] === a[key]);
}

/**
 * Sostituisce le posizioni di questo dispositivo con quelle del server (chi non c'è sul server sparisce).
 * Risponde true se è cambiato qualcosa.
 */
export function applyEntries(dashboardId: string, entries: Record<string, string>): boolean {
  const store = storage();
  if (!store) return false;
  let changed = false;
  const wanted = Object.entries(entries).filter(([key]) => isSharedKey(key, dashboardId));
  const wantedKeys = new Set(wanted.map(([key]) => key));
  try {
    for (const key of localKeys(store, dashboardId)) {
      if (wantedKeys.has(key)) continue;
      store.removeItem(key);
      changed = true;
    }
    for (const [key, value] of wanted) {
      if (store.getItem(key) === value) continue;
      store.setItem(key, value);
      changed = true;
    }
    if (changed) {
      // Il registro verticale/orizzontale riparte da queste posizioni: il telefono ricalcola la sua.
      store.removeItem(layoutStorageKey(dashboardId));
    }
  } catch {
    // ignore
  }
  return changed;
}

/**
 * Sposta in basso di `delta` pixel una posizione `{left, bottom}`.
 * Le posizioni sono ancorate al bordo basso della tela: quando la tela cresce in altezza, la `bottom` cresce
 * della stessa misura e la card resta alla stessa distanza dall'alto. Il resto del valore non si tocca;
 * una posizione che non si capisce (o senza `bottom`, ancorata in alto) resta com'è.
 */
export function shiftPositionValue(raw: string, delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return raw;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return raw;
    const record = parsed as Record<string, unknown>;
    if (typeof record.left !== "number" || typeof record.bottom !== "number" || !Number.isFinite(record.bottom)) {
      return raw;
    }
    return JSON.stringify({ ...record, bottom: record.bottom + delta });
  } catch {
    return raw;
  }
}

export function shiftPositionMap(map: Record<string, string>, delta: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(map)) out[key] = shiftPositionValue(value, delta);
  return out;
}

/**
 * Le chiavi delle card di questo dispositivo sono quelle della disposizione orizzontale (la sola che si condivide).
 * Non lo sono mentre lo schermo sta ancora girando da verticale a orizzontale: il registro dice «verticale» e le
 * chiavi sono quelle del telefono, finché il motore delle card non le scambia.
 */
export function landscapeKeysAreLive(dashboardId: string): boolean {
  const store = storage();
  if (!store || !dashboardId) return false;
  try {
    const layout = readFloatingLayout(store, dashboardId);
    return !layout || layout.active === "landscape";
  } catch {
    return false;
  }
}

/**
 * La tela è cresciuta in altezza di `delta` pixel: sposta in basso le posizioni di questa dashboard della stessa
 * misura, così le card restano dove sono rispetto all'alto e il posto nuovo compare in fondo.
 * Tocca le chiavi delle card e la parte orizzontale del registro di questo dispositivo (quella verticale no:
 * è misurata su un altro schermo).
 *
 * Risponde false, senza toccare niente, quando non è il momento (vedi `landscapeKeysAreLive`). Chi chiama
 * riprova dopo. Risponde true se ha fatto (anche quando non c'era niente da spostare).
 */
export function shiftLandscapeDown(dashboardId: string, delta: number): boolean {
  const store = storage();
  if (!store || !dashboardId || !Number.isFinite(delta)) return false;
  if (delta === 0) return true;
  try {
    const layout = readFloatingLayout(store, dashboardId);
    if (layout && layout.active !== "landscape") return false;
    for (const key of localKeys(store, dashboardId)) {
      const raw = store.getItem(key);
      if (raw == null) continue;
      const next = shiftPositionValue(raw, delta);
      if (next !== raw) store.setItem(key, next);
    }
    if (layout) {
      layout.landscape = shiftPositionMap(layout.landscape, delta);
      if (layout.auto) layout.auto = shiftPositionMap(layout.auto, delta);
      writeFloatingLayout(store, dashboardId, layout);
    }
    return true;
  } catch {
    return false;
  }
}

export function readAppliedRevision(dashboardId: string): string | null {
  try {
    return storage()?.getItem(REVISION_PREFIX + dashboardId) ?? null;
  } catch {
    return null;
  }
}

export function writeAppliedRevision(dashboardId: string, revision: string): void {
  try {
    storage()?.setItem(REVISION_PREFIX + dashboardId, revision);
  } catch {
    // ignore
  }
}

/** Ultima tela conosciuta: serve a disegnare subito la pagina con la misura giusta, prima della risposta del server. */
export function readStageCache(dashboardId: string): StageSize | null {
  try {
    const raw = storage()?.getItem(STAGE_PREFIX + dashboardId);
    return raw ? normalizeStage(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeStageCache(dashboardId: string, stage: StageSize): void {
  try {
    storage()?.setItem(STAGE_PREFIX + dashboardId, JSON.stringify(stage));
  } catch {
    // ignore
  }
}

/**
 * Cosa fare dopo aver letto il server.
 * Si sostituisce la disposizione di questo dispositivo solo quando sul server è cambiata dopo l'ultima volta
 * (la data cambia a ogni salvataggio): così le posizioni verticali del telefono non vengono toccate a ogni controllo.
 */
export function planSync(input: {
  remote: SharedLayoutResult;
  local: Record<string, string>;
  appliedRevision: string | null;
  /** Schermo orizzontale con la tela attiva: solo da qui si può pubblicare, e le chiavi locali sono quelle orizzontali. */
  landscape: boolean;
}): SyncAction {
  const { remote, local, appliedRevision, landscape } = input;
  if (remote.kind === "error") return { kind: "wait" };
  if (remote.kind === "none") {
    return landscape && Object.keys(local).length > 0 ? { kind: "seed" } : { kind: "wait" };
  }
  const { layout } = remote;
  // Dopo un ripristino la disposizione è vuota: le card si sono sistemate da sole e questo dispositivo la rende quella di tutti.
  if (
    landscape &&
    appliedRevision === layout.updatedAt &&
    Object.keys(layout.entries).length === 0 &&
    Object.keys(local).length > 0
  ) {
    return { kind: "seed" };
  }
  if (appliedRevision === layout.updatedAt) return { kind: "wait" };
  if (landscape && sameEntries(layout.entries, local)) return { kind: "remember", layout };
  return { kind: "apply", layout };
}

export async function fetchSharedLayout(dashboardId: string, signal?: AbortSignal): Promise<SharedLayoutResult> {
  try {
    const res = await fetch(`/api/device-layouts?id=${encodeURIComponent(sharedLayoutId(dashboardId))}`, {
      cache: "no-store",
      signal,
    });
    if (res.status === 404) return { kind: "none" };
    if (!res.ok) return { kind: "error" };
    const data = (await res.json()) as {
      device?: { updatedAt?: string; width?: number; height?: number; entries?: Record<string, string> };
    };
    const device = data.device;
    if (!device?.updatedAt || !device.entries) return { kind: "error" };
    return {
      kind: "found",
      layout: {
        updatedAt: device.updatedAt,
        // La misura della tela è la misura dello schermo su cui la disposizione è stata salvata.
        stage: normalizeStage({ w: device.width, h: device.height }),
        entries: device.entries,
      },
    };
  } catch {
    return { kind: "error" };
  }
}

/**
 * Salva le posizioni di questo dispositivo come quelle di tutti, insieme alla misura della tela.
 * `entries` si passa solo per salvare una disposizione vuota (ripristino). Risponde la data di salvataggio, o null.
 */
export async function publishSharedLayout(
  dashboardId: string,
  stage: StageSize | null,
  entries: Record<string, string> = collectEntries(dashboardId)
): Promise<string | null> {
  try {
    const res = await fetch("/api/device-layouts", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: sharedLayoutId(dashboardId),
        name: "Disposizione condivisa",
        width: stage?.w ?? 0,
        height: stage?.h ?? 0,
        dashboardId,
        entries,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { updatedAt?: string };
    return data.updatedAt ?? null;
  } catch {
    return null;
  }
}

/**
 * Rimette le card al loro posto su tutti i dispositivi: cancella le posizioni e prende come riferimento
 * lo schermo di questo dispositivo (se è orizzontale; altrimenti resta la tela di prima).
 * Gli altri dispositivi vedono la disposizione vuota, e le card si sistemano da sole.
 */
export async function resetSharedLayout(dashboardId: string): Promise<boolean> {
  if (typeof window === "undefined" || !dashboardId) return false;
  const stage =
    stageFromViewport({ width: window.innerWidth, height: window.innerHeight }) ?? readStageCache(dashboardId);
  const savedAt = await publishSharedLayout(dashboardId, stage, {});
  if (!savedAt) return false;
  applyEntries(dashboardId, {});
  try {
    storage()?.removeItem(layoutStorageKey(dashboardId));
  } catch {
    // ignore
  }
  writeAppliedRevision(dashboardId, savedAt);
  if (stage) writeStageCache(dashboardId, stage);
  return true;
}
