/**
 * Pubblica le dashboard di Dashboard MAG tra le Plance di Home Assistant.
 *
 * Per ogni dashboard crea (o aggiorna) una plancia `mag-<nome>` con una sola scheda a
 * tutto schermo (`custom:dashboard-mag-card`, vedi public/ha/dashboard-mag-card.js).
 * La card viene copiata in /config/www da run.sh all'avvio dell'add-on; qui si registra
 * come risorsa Lovelace. Server-side only.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getSupervisorToken, SUPERVISOR_CORE_URL } from "./addon";
import { HaCommandError, withLovelaceSocket } from "./lovelace-ws";
import type { HaWsConfig } from "./ws-commands";

export const CARD_FILE = "dashboard-mag-card.js";
export const CARD_RESOURCE_URL = `/local/${CARD_FILE}`;
export const CARD_TYPE = "custom:dashboard-mag-card";
const PUBLISHED_FILE = "ha-published.json";
const CARD_STATUS_FILE = "ha-card.json";

export type CardState = "ok" | "restart" | "no_mount" | "unknown";

export type IngressInfo = { slug: string; ingressEntry: string };

export type PublishContext = {
  ws: HaWsConfig;
  ingress: IngressInfo;
  version: string;
  dir: string;
};

export type PublishedMap = Record<string, string>;

export type PublishedItem = { id: string; name: string; urlPath: string | null; published: boolean };

export type PublishResult = { urlPath: string; needsRestart: boolean };

export function dataDir(): string {
  return (
    process.env.HA_PUBLISH_DIR?.trim() ||
    process.env.OWNER_PIN_DIR?.trim() ||
    process.env.HOUSE_PLAN_DIR?.trim() ||
    (existsSync("/data") ? "/data" : path.join(process.cwd(), "data"))
  );
}

/** Nome della dashboard → `mag-salotto` (Home Assistant vuole un trattino nell'indirizzo). */
export function slugForUrlPath(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `mag-${base || "dashboard"}`;
}

export function readPublished(dir: string): PublishedMap {
  try {
    const data = JSON.parse(readFileSync(path.join(dir, PUBLISHED_FILE), "utf8")) as unknown;
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const out: PublishedMap = {};
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (typeof value === "string" && value) out[key] = value;
      }
      return out;
    }
  } catch {
    // nessuna dashboard pubblicata
  }
  return {};
}

function writePublished(dir: string, map: PublishedMap): void {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, PUBLISHED_FILE);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(map), "utf8");
  renameSync(tmp, file);
}

/** Stato scritto da run.sh: la card è stata copiata nella cartella www di Home Assistant? */
export function readCardState(dir: string): CardState {
  try {
    const data = JSON.parse(readFileSync(path.join(dir, CARD_STATUS_FILE), "utf8")) as { state?: unknown };
    if (data.state === "ok" || data.state === "restart" || data.state === "no_mount") return data.state;
  } catch {
    // run.sh non ha scritto nulla (versione vecchia)
  }
  return "unknown";
}

/** Indirizzo del Supervisor (cambia solo nelle prove: HA_SUPERVISOR_URL). */
function supervisorBase(): string {
  return (process.env.HA_SUPERVISOR_URL?.trim() || "http://supervisor").replace(/\/+$/, "");
}

/** Indirizzo Ingress dell'add-on, chiesto al Supervisor. */
export async function fetchIngressInfo(token: string, fetchImpl: typeof fetch = fetch): Promise<IngressInfo> {
  const res = await fetchImpl(`${supervisorBase()}/addons/self/info`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Il Supervisor ha risposto ${res.status}`);
  const body = (await res.json()) as { data?: { slug?: unknown; ingress_entry?: unknown } };
  const slug = body.data?.slug;
  const entry = body.data?.ingress_entry;
  if (typeof slug !== "string" || typeof entry !== "string" || !entry.startsWith("/api/hassio_ingress/")) {
    throw new Error("Indirizzo Ingress non disponibile");
  }
  return { slug, ingressEntry: entry.replace(/\/+$/, "") };
}

/**
 * Versione della card nell'indirizzo della risorsa: Home Assistant tiene i file di /local in cache
 * per giorni, quindi l'indirizzo deve cambiare ogni volta che cambia il contenuto della card.
 */
export function cardVersion(appVersion: string, cardFile = path.join(process.cwd(), "public", "ha", CARD_FILE)): string {
  try {
    const hash = createHash("sha1").update(readFileSync(cardFile)).digest("hex").slice(0, 8);
    return `${appVersion}-${hash}`;
  } catch {
    return appVersion;
  }
}

export async function buildContext(fetchImpl: typeof fetch = fetch): Promise<PublishContext | null> {
  const token = getSupervisorToken();
  if (!token || !(process.env.HA_ADDON === "1" || process.env.HA_ADDON === "true")) return null;
  const ingress = await fetchIngressInfo(token, fetchImpl);
  return {
    ws: { baseUrl: process.env.HA_SUPERVISOR_URL?.trim() ? `${supervisorBase()}/core` : SUPERVISOR_CORE_URL, token },
    ingress,
    version: cardVersion(process.env.APP_VERSION?.trim() || "0"),
    dir: dataDir(),
  };
}

type HaDashboard = { id: string; url_path: string; title?: string };
type HaResource = { id: string; url: string; type?: string };

function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function cardConfigFor(ingress: IngressInfo, dashboardId: string) {
  return {
    type: CARD_TYPE,
    entry: ingress.ingressEntry,
    slug: ingress.slug,
    path: `/dashboards/${encodeURIComponent(dashboardId)}`,
  };
}

export async function publishToHa(
  ctx: PublishContext,
  dashboard: { id: string; name: string }
): Promise<PublishResult> {
  const cardState = readCardState(ctx.dir);
  if (cardState === "no_mount") {
    throw new HaCommandError("no_mount", "La card non è nella cartella di Home Assistant.");
  }
  const title = dashboard.name.trim() || "Dashboard MAG";
  const published = readPublished(ctx.dir);
  const wantedResource = `${CARD_RESOURCE_URL}?v=${encodeURIComponent(ctx.version)}`;

  const urlPath = await withLovelaceSocket(ctx.ws, async (send) => {
    const resources = asList<HaResource>(await send({ type: "lovelace/resources" }));
    const current = resources.find((r) => typeof r.url === "string" && r.url.split("?")[0] === CARD_RESOURCE_URL);
    if (!current) {
      await send({ type: "lovelace/resources/create", res_type: "module", url: wantedResource });
    } else if (current.url !== wantedResource) {
      await send({ type: "lovelace/resources/update", resource_id: current.id, res_type: "module", url: wantedResource });
    }

    const dashboards = asList<HaDashboard>(await send({ type: "lovelace/dashboards/list" }));
    const mine = new Set(Object.entries(published).filter(([id]) => id !== dashboard.id).map(([, p]) => p));
    let target = published[dashboard.id] ?? "";
    let existing = target ? dashboards.find((d) => d.url_path === target) : undefined;
    if (!existing) {
      const base = slugForUrlPath(title);
      let candidate = base;
      let n = 2;
      while (dashboards.some((d) => d.url_path === candidate) || mine.has(candidate)) {
        candidate = `${base}-${n}`;
        n += 1;
      }
      target = candidate;
      await send({
        type: "lovelace/dashboards/create",
        url_path: target,
        title,
        icon: "mdi:view-dashboard-variant",
        show_in_sidebar: true,
        require_admin: false,
      });
    } else {
      await send({ type: "lovelace/dashboards/update", dashboard_id: existing.id, title });
    }

    await send({
      type: "lovelace/config/save",
      url_path: target,
      config: {
        title,
        views: [
          {
            title,
            path: "mag",
            panel: true,
            cards: [cardConfigFor(ctx.ingress, dashboard.id)],
          },
        ],
      },
    });
    return target;
  });

  writePublished(ctx.dir, { ...published, [dashboard.id]: urlPath });
  return { urlPath, needsRestart: cardState === "restart" };
}

export async function unpublishFromHa(ctx: PublishContext, dashboardId: string): Promise<void> {
  const published = readPublished(ctx.dir);
  const target = published[dashboardId];
  if (!target) return;
  await withLovelaceSocket(ctx.ws, async (send) => {
    const dashboards = asList<HaDashboard>(await send({ type: "lovelace/dashboards/list" }));
    const existing = dashboards.find((d) => d.url_path === target);
    if (existing) await send({ type: "lovelace/dashboards/delete", dashboard_id: existing.id });
  });
  const next = { ...published };
  delete next[dashboardId];
  writePublished(ctx.dir, next);
}

/** Quali dashboard risultano davvero presenti tra le Plance. */
export async function listPublished(
  ctx: PublishContext,
  dashboards: ReadonlyArray<{ id: string; name: string }>
): Promise<{ items: PublishedItem[]; reachable: boolean }> {
  const published = readPublished(ctx.dir);
  let present: Set<string> | null = null;
  try {
    present = await withLovelaceSocket(ctx.ws, async (send) => {
      const list = asList<HaDashboard>(await send({ type: "lovelace/dashboards/list" }));
      return new Set(list.map((d) => d.url_path));
    });
  } catch {
    present = null;
  }
  return {
    reachable: present !== null,
    items: dashboards.map((d) => {
      const urlPath = published[d.id] ?? null;
      return {
        id: d.id,
        name: d.name,
        urlPath,
        published: Boolean(urlPath && (present === null || present.has(urlPath))),
      };
    }),
  };
}
