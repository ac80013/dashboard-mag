/** Arrivi e uscite delle persone di Home Assistant (person.*): riconoscimento, frasi e calcoli della mappa. */

export type PresenceDirection = "in" | "out";

export type PresenceEvent = {
  id: string;
  entityId: string;
  name: string;
  direction: PresenceDirection;
  /** Quando è successo (ms). */
  at: number;
  /** Avviso ancora da mostrare in alto. */
  toast: boolean;
};

export type PersonSnapshot = { entityId: string; name: string; state: string; lastChanged?: number };

/** Oltre questo tempo l'avviso in alto non serve più: resta solo nella campanella. */
export const PRESENCE_TOAST_MAX_AGE_MS = 3 * 60_000;
/** Un'uscita e un rientro così vicini sono quasi sempre il GPS che balla: si annullano. */
export const PRESENCE_BOUNCE_MS = 3 * 60_000;
export const PRESENCE_HISTORY_MS = 24 * 60 * 60_000;
export const PRESENCE_HISTORY_MAX = 12;

const NO_STATE = new Set(["", "unknown", "unavailable", "none"]);

export function isKnownPersonState(state: string | null | undefined): boolean {
  return !NO_STATE.has((state ?? "").trim().toLowerCase());
}

const MALE_IN_A = new Set(["andrea", "luca", "nicola", "mattia", "elia", "gianluca", "battista", "enea", "tobia", "isaia", "zaccaria", "geremia", "noa", "pianluca", "pierluca"]);
const FEMALE_OTHER = new Set([
  "beatrice", "alice", "irene", "adele", "agnese", "clotilde", "matilde", "rachele", "michelle", "nicole", "noemi", "naomi",
  "ester", "carmen", "miriam", "miriem", "ines", "iris", "sarah", "deborah", "giuditta", "elisabeth", "karen", "vivien", "vivian",
  "isabel", "isabelle", "chloe", "cloe", "zoe", "penelope", "mercedes", "dolores", "consuelo", "ingrid", "astrid", "jennifer", "mary",
]);

/** Home Assistant non dice se è lui o lei: si capisce dal nome (basta per «rientrato/rientrata»). */
export function isFeminineName(name: string): boolean {
  const first = name.trim().toLowerCase().split(/\s+/)[0] ?? "";
  if (MALE_IN_A.has(first)) return false;
  return first.endsWith("a") || FEMALE_OTHER.has(first);
}

export function presencePhrase(name: string, direction: PresenceDirection): string {
  const end = isFeminineName(name) ? "a" : "o";
  return direction === "in" ? `${name} è rientrat${end}` : `${name} è uscit${end}`;
}

const isHome = (state: string) => state.trim().toLowerCase() === "home";

/**
 * Confronta le persone con l'ultimo stato valido conosciuto. Gli stati «sconosciuto/non disponibile» (riavvio di
 * Home Assistant, telefono spento) si saltano. Restituisce gli stati aggiornati e l'elenco degli eventi.
 */
export function applyPresence(
  people: PersonSnapshot[],
  known: Record<string, string>,
  events: PresenceEvent[],
  now: number
): { known: Record<string, string>; events: PresenceEvent[]; changed: boolean } {
  let changed = false;
  const nextKnown = { ...known };
  let nextEvents = events;
  for (const person of people) {
    if (!isKnownPersonState(person.state)) continue;
    const before = nextKnown[person.entityId];
    if (before === person.state) continue;
    nextKnown[person.entityId] = person.state;
    changed = true;
    if (before === undefined || isHome(before) === isHome(person.state)) continue;
    const direction: PresenceDirection = isHome(person.state) ? "in" : "out";
    const at = person.lastChanged && person.lastChanged <= now ? person.lastChanged : now;
    const last = nextEvents.find((e) => e.entityId === person.entityId);
    if (last && last.direction !== direction && at - last.at < PRESENCE_BOUNCE_MS) {
      nextEvents = nextEvents.filter((e) => e !== last);
      continue;
    }
    nextEvents = [
      {
        id: `${person.entityId}-${at}`,
        entityId: person.entityId,
        name: person.name,
        direction,
        at,
        toast: now - at < PRESENCE_TOAST_MAX_AGE_MS,
      },
      ...nextEvents.filter((e) => e.id !== `${person.entityId}-${at}`),
    ];
  }
  const kept = nextEvents.filter((e) => now - e.at < PRESENCE_HISTORY_MS).slice(0, PRESENCE_HISTORY_MAX);
  if (kept.length !== events.length || kept.some((e, i) => e !== events[i])) changed = true;
  return { known: nextKnown, events: kept, changed };
}

export function clockLabel(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function agoLabel(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000);
  if (minutes < 1) return "adesso";
  if (minutes < 60) return `${minutes} min fa`;
  return clockLabel(at);
}

// ── Mappa ────────────────────────────────────────────────────────────────────

export const TILE_SIZE = 256;
export const MAP_MIN_ZOOM = 10;
export const MAP_MAX_ZOOM = 18;

/** Posizione in pixel sulla mappa del mondo (proiezione Web Mercator). */
export function worldPixel(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * scale, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale };
}

export type MapTile = { key: string; x: number; y: number; left: number; top: number };

/** Riquadri che servono per una mappa larga × alta con il punto al centro. */
export function mapTiles(lat: number, lon: number, zoom: number, width: number, height: number): MapTile[] {
  const center = worldPixel(lat, lon, zoom);
  const originX = center.x - width / 2;
  const originY = center.y - height / 2;
  const count = 2 ** zoom;
  const tiles: MapTile[] = [];
  for (let ty = Math.floor(originY / TILE_SIZE); ty * TILE_SIZE < originY + height; ty += 1) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = Math.floor(originX / TILE_SIZE); tx * TILE_SIZE < originX + width; tx += 1) {
      const x = ((tx % count) + count) % count;
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        x,
        y: ty,
        left: Math.round(tx * TILE_SIZE - originX),
        top: Math.round(ty * TILE_SIZE - originY),
      });
    }
  }
  return tiles;
}

/** Controlla i numeri di un riquadro chiesto dal browser. */
export function parseTile(z: string | null, x: string | null, y: string | null): { z: number; x: number; y: number } | null {
  if (![z, x, y].every((v) => v != null && /^\d{1,7}$/.test(v))) return null;
  const tile = { z: Number(z), x: Number(x), y: Number(y) };
  if (tile.z < MAP_MIN_ZOOM || tile.z > MAP_MAX_ZOOM) return null;
  const count = 2 ** tile.z;
  return tile.x < count && tile.y < count ? tile : null;
}
