/**
 * Piantina 3D (isometrica) della casa: un solo piano, stanze che si aggiungono e si tolgono.
 * Le stanze stanno su una griglia di celle; qui ci sono tipi, geometria e controlli.
 */

export type RoomKind =
  | "cucina"
  | "bagno"
  | "living"
  | "camera"
  | "cameretta"
  | "giardino"
  | "balcone"
  | "garage"
  | "lavanderia"
  | "tecnico"
  | "altro";

export type FurnitureType =
  | "sofa" | "armchair" | "tv" | "coffee_table" | "dining_table" | "chair" | "bed_double" | "bed_single"
  | "nightstand" | "wardrobe" | "desk" | "bookcase" | "rug" | "plant" | "lamp" | "counter" | "fridge"
  | "island" | "bathtub" | "shower" | "toilet" | "vanity" | "washer" | "car" | "shelf" | "tree" | "bush"
  | "pond" | "patio_table" | "boiler" | "rack";

/** Un mobile dentro una stanza: (x, y) è il centro in celle della stanza; rot in passi da 90° orari. */
export type PlanFurniture = { id: string; type: FurnitureType; x: number; y: number; rot: number };

export type PlanRoom = {
  id: string;
  kind: RoomKind;
  name: string;
  /** Posizione e dimensione in celle di griglia. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Rotazione dell'arredo in passi da 90° (0-3). */
  rot?: number;
  /** Mobili della stanza. Se manca si usa l'arredo predefinito del tipo di stanza. */
  furniture?: PlanFurniture[];
  /** Luci della stanza: la stanza si illumina se almeno una è accesa. */
  lights: string[];
  /** Sensore di potenza (W o kW). */
  powerEntity?: string;
  /** Sensore di temperatura. */
  tempEntity?: string;
  /** Sensore di umidità. */
  humidityEntity?: string;
  /** Termostato / condizionatore (entità climate). */
  climate?: string;
  /** Tapparelle della stanza (entità cover). */
  covers: string[];
  /** Lettori multimediali della stanza (entità media_player). */
  media: string[];
  /** Stanza dell'app da aprire al tocco (areaId). */
  link?: string;
};

export type HousePlan = {
  version: 1;
  /** Mostra la piantina al posto della villa nella pagina Energia. */
  enabled: boolean;
  /** Ingrandimento della piantina (1 = adattata allo spazio). */
  scale: number;
  /** Angolo di vista salvato (gradi): az = rotazione attorno alla casa, el = inclinazione. */
  cam?: { az: number; el: number };
  rooms: PlanRoom[];
};

export const PLAN_COLS = 14;
export const PLAN_ROWS = 10;

export type RoomPreset = { kind: RoomKind; name: string; w: number; h: number };

/** Stanze pronte da aggiungere. */
export const ROOM_PRESETS: RoomPreset[] = [
  { kind: "cucina", name: "Cucina", w: 4, h: 3 },
  { kind: "bagno", name: "Bagno", w: 2, h: 3 },
  { kind: "living", name: "Living", w: 5, h: 4 },
  { kind: "camera", name: "Camera da letto", w: 4, h: 4 },
  { kind: "cameretta", name: "Cameretta", w: 3, h: 3 },
  { kind: "giardino", name: "Giardino", w: 5, h: 3 },
  { kind: "balcone", name: "Balcone", w: 3, h: 2 },
  { kind: "garage", name: "Garage", w: 4, h: 4 },
  { kind: "lavanderia", name: "Lavanderia", w: 2, h: 2 },
  { kind: "tecnico", name: "Locale tecnico", w: 2, h: 2 },
];

export function presetFor(kind: RoomKind): RoomPreset {
  return ROOM_PRESETS.find((p) => p.kind === kind) ?? { kind: "altro", name: "Stanza", w: 3, h: 3 };
}

export const MIN_PLAN_SCALE = 0.4;
export const MAX_PLAN_SCALE = 3;

export function clampScale(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 1;
  return Math.round(Math.min(MAX_PLAN_SCALE, Math.max(MIN_PLAN_SCALE, n)) * 100) / 100;
}

export const DEFAULT_PLAN: HousePlan = {
  version: 1,
  enabled: false,
  scale: 1,
  rooms: [],
};

/** Piantina di partenza quando la si attiva la prima volta. */
export function starterPlan(): HousePlan {
  const make = (kind: RoomKind, x: number, y: number, w: number, h: number): PlanRoom => ({
    id: `r-${kind}-${x}-${y}`,
    kind,
    name: presetFor(kind).name,
    x,
    y,
    w,
    h,
    lights: [],
    covers: [],
    media: [],
  });
  return {
    version: 1,
    enabled: true,
    scale: 1,
    rooms: [make("living", 0, 0, 5, 4), make("cucina", 5, 0, 4, 3), make("bagno", 9, 0, 2, 3), make("camera", 0, 4, 4, 4)],
  };
}

function isKind(value: unknown): value is RoomKind {
  return typeof value === "string" && (ROOM_PRESETS.some((p) => p.kind === value) || value === "altro");
}

function str(value: unknown, max = 120): string | undefined {
  if (typeof value !== "string") return undefined;
  const t = value.trim().slice(0, max);
  return t || undefined;
}

function strList(value: unknown): string[] {
  return (Array.isArray(value) ? value : [])
    .map((l) => str(l, 120))
    .filter((l): l is string => !!l)
    .slice(0, 30);
}

function sanitizeFurniture(value: unknown, w: number, h: number): PlanFurniture[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: PlanFurniture[] = [];
  const seen = new Set<string>();
  for (const item of value.slice(0, 60)) {
    if (typeof item !== "object" || item === null) continue;
    const f = item as Record<string, unknown>;
    if (typeof f.type !== "string" || !(f.type in FURNITURE_CATALOG)) continue;
    let id = str(f.id, 60) ?? `f-${out.length}`;
    if (seen.has(id)) id = `${id}-${out.length}`;
    seen.add(id);
    const x = typeof f.x === "number" && Number.isFinite(f.x) ? f.x : w / 2;
    const y = typeof f.y === "number" && Number.isFinite(f.y) ? f.y : h / 2;
    out.push({ id, type: f.type as FurnitureType, x: Math.min(w, Math.max(0, x)), y: Math.min(h, Math.max(0, y)), rot: int(f.rot, 0, 0, 3) });
  }
  return out;
}

function int(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

/** Pulisce quello che arriva dal browser o dal file. */
export function sanitizePlan(input: unknown): HousePlan {
  if (typeof input !== "object" || input === null) return { ...DEFAULT_PLAN, rooms: [] };
  const raw = input as Record<string, unknown>;
  const rooms: PlanRoom[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw.rooms) ? raw.rooms.slice(0, 40) : []) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    const kind: RoomKind = isKind(r.kind) ? r.kind : "altro";
    let id = str(r.id, 60) ?? `r-${rooms.length}-${Date.now()}`;
    if (seen.has(id)) id = `${id}-${rooms.length}`;
    seen.add(id);
    const w = int(r.w, 3, 1, PLAN_COLS);
    const h = int(r.h, 3, 1, PLAN_ROWS);
    rooms.push({
      id,
      kind,
      name: str(r.name, 40) ?? presetFor(kind).name,
      x: int(r.x, 0, 0, PLAN_COLS - w),
      y: int(r.y, 0, 0, PLAN_ROWS - h),
      w,
      h,
      rot: int(r.rot, 0, 0, 3),
      furniture: sanitizeFurniture(r.furniture, w, h),
      lights: strList(r.lights),
      powerEntity: str(r.powerEntity, 120),
      tempEntity: str(r.tempEntity, 120),
      humidityEntity: str(r.humidityEntity, 120),
      climate: str(r.climate, 120),
      covers: strList(r.covers),
      media: strList(r.media),
      link: str(r.link, 120),
    });
  }
  const camRaw = raw.cam as Record<string, unknown> | undefined;
  const cam =
    camRaw && typeof camRaw === "object" && typeof camRaw.az === "number" && typeof camRaw.el === "number" && Number.isFinite(camRaw.az) && Number.isFinite(camRaw.el)
      ? { az: Math.round(((camRaw.az % 360) + 360) % 360), el: Math.round(Math.min(80, Math.max(15, camRaw.el))) }
      : undefined;
  return { version: 1, enabled: raw.enabled === true, scale: clampScale(raw.scale), ...(cam ? { cam } : {}), rooms };
}

export function roomsOverlap(a: Pick<PlanRoom, "x" | "y" | "w" | "h">, b: Pick<PlanRoom, "x" | "y" | "w" | "h">): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function fitsInGrid(r: Pick<PlanRoom, "x" | "y" | "w" | "h">): boolean {
  return r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1 && r.x + r.w <= PLAN_COLS && r.y + r.h <= PLAN_ROWS;
}

/** Il rettangolo sta in griglia e non tocca altre stanze (tranne `ignoreId`). */
export function isFree(rect: Pick<PlanRoom, "x" | "y" | "w" | "h">, rooms: PlanRoom[], ignoreId?: string): boolean {
  if (!fitsInGrid(rect)) return false;
  return rooms.every((r) => r.id === ignoreId || !roomsOverlap(rect, r));
}

/** Primo posto libero per una stanza di quella dimensione (null se non c'è spazio). */
export function findFreeSpot(rooms: PlanRoom[], w: number, h: number): { x: number; y: number } | null {
  for (let y = 0; y + h <= PLAN_ROWS; y += 1) {
    for (let x = 0; x + w <= PLAN_COLS; x += 1) {
      if (isFree({ x, y, w, h }, rooms)) return { x, y };
    }
  }
  return null;
}

/** Aggiunge una stanza pronta; prova a rimpicciolirla se non c'è spazio. Null se la piantina è piena. */
export function addRoom(plan: HousePlan, kind: RoomKind, name?: string): HousePlan | null {
  const preset = presetFor(kind);
  let w = preset.w;
  let h = preset.h;
  let spot = findFreeSpot(plan.rooms, w, h);
  while (!spot && (w > 2 || h > 2)) {
    if (w >= h && w > 2) w -= 1;
    else if (h > 2) h -= 1;
    spot = findFreeSpot(plan.rooms, w, h);
  }
  if (!spot) return null;
  const base = name?.trim() || preset.name;
  const sameCount = plan.rooms.filter((r) => r.kind === kind).length;
  const room: PlanRoom = {
    id: `r-${kind}-${Date.now().toString(36)}${sameCount}`,
    kind,
    name: sameCount > 0 && !name ? `${base} ${sameCount + 1}` : base,
    ...spot,
    w,
    h,
    lights: [],
    covers: [],
    media: [],
  };
  return { ...plan, rooms: [...plan.rooms, room] };
}

export function updateRoom(plan: HousePlan, id: string, patch: Partial<PlanRoom>): HousePlan {
  return { ...plan, rooms: plan.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) };
}

export function removeRoom(plan: HousePlan, id: string): HousePlan {
  return { ...plan, rooms: plan.rooms.filter((r) => r.id !== id) };
}

/** Ruota la stanza di 90°: scambia larghezza e profondità e gira i mobili. Se non c'è posto, gira solo l'arredo. */
export function rotateRoom(plan: HousePlan, id: string): HousePlan {
  const cur = plan.rooms.find((r) => r.id === id);
  if (!cur) return plan;
  const rot = ((cur.rot ?? 0) + 1) % 4;
  const w = cur.h;
  const h = cur.w;
  if (w === cur.w && h === cur.h) return updateRoom(plan, id, { rot });
  const others = plan.rooms.filter((r) => r.id !== id);
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let y = 0; y + h <= PLAN_ROWS; y += 1) {
    for (let x = 0; x + w <= PLAN_COLS; x += 1) {
      if (!isFree({ x, y, w, h }, others)) continue;
      const d = Math.abs(x - cur.x) + Math.abs(y - cur.y);
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  // Niente spazio per girare anche il perimetro: gira solo l'arredo, la stanza resta dov'è.
  if (!best) return updateRoom(plan, id, { rot });
  // I mobili girano con la stanza: (x, y) → (h_vecchia - y, x) e ogni mobile ruota di 90°.
  const furniture = cur.furniture?.map((f) => ({ ...f, x: cur.h - f.y, y: f.x, rot: (f.rot + 1) % 4 }));
  return updateRoom(plan, id, { rot, w, h, ...best, ...(furniture ? { furniture } : {}) });
}

/** Sposta/ridimensiona solo se il risultato è valido; altrimenti lascia tutto com'era. */
export function tryMoveRoom(plan: HousePlan, id: string, next: Partial<Pick<PlanRoom, "x" | "y" | "w" | "h">>): HousePlan {
  const current = plan.rooms.find((r) => r.id === id);
  if (!current) return plan;
  const rect = { x: current.x, y: current.y, w: current.w, h: current.h, ...next };
  if (!isFree(rect, plan.rooms, id)) return plan;
  const furniture =
    current.furniture && (rect.w !== current.w || rect.h !== current.h)
      ? current.furniture.map((f) => clampFurniture(f, rect))
      : undefined;
  return updateRoom(plan, id, { ...rect, ...(furniture ? { furniture } : {}) });
}

/* ------------------------------------------------------------------ */
/* Proiezione isometrica                                              */
/* ------------------------------------------------------------------ */

export const ISO_SCALE = 60;
const COS30 = Math.sqrt(3) / 2;

export type Pt = { x: number; y: number };

/** Cella (gx, gy) a quota gz → punto dello schermo. */
export function iso(gx: number, gy: number, gz = 0, scale = ISO_SCALE): Pt {
  return { x: (gx - gy) * COS30 * scale, y: (gx + gy) * 0.5 * scale - gz * scale };
}

/** Spostamento sullo schermo (a quota 0) → spostamento in celle. */
export function screenDeltaToGrid(dx: number, dy: number, scale = ISO_SCALE): { gx: number; gy: number } {
  const a = dx / (COS30 * scale); // gx - gy
  const b = dy / (0.5 * scale); // gx + gy
  return { gx: (a + b) / 2, gy: (b - a) / 2 };
}

export type Box = { minX: number; minY: number; width: number; height: number };

/** Riquadro (viewBox) che contiene tutte le stanze con un po' di margine. */
export function planViewBox(rooms: Pick<PlanRoom, "x" | "y" | "w" | "h">[], pad = 1.2, scale = ISO_SCALE): Box {
  if (rooms.length === 0) {
    const a = iso(0, 0, 1, scale);
    const b = iso(6, 6, 0, scale);
    return { minX: -b.x - 40, minY: a.y - 20, width: b.x * 2 + 80, height: b.y - a.y + 60 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const r of rooms) {
    for (const [gx, gy, gz] of [
      [r.x, r.y, 1.1],
      [r.x + r.w, r.y, 0],
      [r.x + r.w, r.y + r.h, -0.2],
      [r.x, r.y + r.h, 0],
    ] as const) {
      const p = iso(gx, gy, gz, scale);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  const m = pad * scale * 0.5;
  return { minX: minX - m, minY: minY - m - 24, width: maxX - minX + m * 2, height: maxY - minY + m * 2 + 24 };
}

/** Ordine di disegno: dal fondo al davanti. */
export function sortRoomsBackToFront<T extends Pick<PlanRoom, "x" | "y" | "w" | "h">>(rooms: T[]): T[] {
  return [...rooms].sort((a, b) => a.x + a.w / 2 + (a.y + a.h / 2) - (b.x + b.w / 2 + (b.y + b.h / 2)));
}

/** Potenza in kW (sensori in W o kW). */
export function powerToKw(state: string | undefined, unit: unknown): number | null {
  if (state == null) return null;
  const n = Number(String(state).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return String(unit ?? "").toLowerCase() === "kw" ? n : n / 1000;
}

export function formatPlanPower(kw: number): string {
  const abs = Math.abs(kw);
  if (abs >= 1) return `${kw.toFixed(abs >= 10 ? 0 : 1).replace(".", ",")} kW`;
  return `${Math.round(kw * 1000)} W`;
}

/* ------------------------------------------------------------------ */
/* Stato in tempo reale di una stanza                                  */
/* ------------------------------------------------------------------ */

type StateLike = { state?: unknown; attributes?: Record<string, unknown> } | undefined;
export type StateMap = Record<string, StateLike>;

export type RoomLive = {
  lit: boolean;
  lightsOn: number;
  powerText: string | null;
  tempText: string | null;
  humidityText: string | null;
  /** Termostato: "heat" | "cool" | ... | "off" | null se non collegato. */
  climateMode: string | null;
  /** Tapparelle aperte / totali (null se non ce ne sono). */
  covers: { open: number; total: number } | null;
  mediaPlaying: boolean;
};

function num(value: unknown): number | null {
  if (value == null) return null;
  const raw = String(value).trim().replace(",", ".");
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Quello che serve per disegnare la stanza, preso dallo stato di Home Assistant. */
export function roomLiveInfo(room: PlanRoom, states: StateMap): RoomLive {
  const lightsOn = room.lights.filter((id) => states[id]?.state === "on").length;

  let powerText: string | null = null;
  if (room.powerEntity) {
    const ent = states[room.powerEntity];
    const kw = powerToKw(ent?.state as string | undefined, ent?.attributes?.unit_of_measurement);
    if (kw != null) powerText = formatPlanPower(kw);
  }

  const climateState = room.climate ? states[room.climate] : undefined;
  let temp = room.tempEntity ? num(states[room.tempEntity]?.state) : null;
  if (temp == null && climateState) temp = num(climateState.attributes?.current_temperature);
  let hum = room.humidityEntity ? num(states[room.humidityEntity]?.state) : null;
  if (hum == null && climateState) hum = num(climateState.attributes?.current_humidity);

  let climateMode: string | null = null;
  if (room.climate && climateState && typeof climateState.state === "string" && climateState.state !== "unavailable" && climateState.state !== "unknown") {
    const action = climateState.attributes?.hvac_action;
    climateMode = typeof action === "string" && action !== "idle" && action !== "off" ? action : climateState.state;
  }

  let covers: RoomLive["covers"] = null;
  if (room.covers.length > 0) {
    const open = room.covers.filter((id) => {
      const st = states[id];
      if (!st) return false;
      const pos = num(st.attributes?.current_position);
      if (pos != null) return pos > 0;
      return st.state === "open" || st.state === "opening";
    }).length;
    covers = { open, total: room.covers.length };
  }

  return {
    lit: lightsOn > 0,
    lightsOn,
    powerText,
    tempText: temp == null ? null : `${temp.toFixed(1).replace(".", ",")}°`,
    humidityText: hum == null ? null : `${Math.round(hum)}%`,
    climateMode,
    covers,
    mediaPlaying: room.media.some((id) => states[id]?.state === "playing"),
  };
}

/* ------------------------------------------------------------------ */
/* Mobili                                                              */
/* ------------------------------------------------------------------ */

/** Ingombro (larghezza × profondità, in celle) con rot = 0; il "davanti" guarda verso +y. */
export const FURNITURE_CATALOG: Record<FurnitureType, { label: string; w: number; d: number; outdoor?: boolean }> = {
  sofa: { label: "Divano", w: 2.2, d: 0.95 },
  armchair: { label: "Poltrona", w: 0.9, d: 0.9 },
  tv: { label: "TV con mobile", w: 1.6, d: 0.4 },
  coffee_table: { label: "Tavolino", w: 1.0, d: 0.6 },
  dining_table: { label: "Tavolo da pranzo", w: 1.5, d: 0.9 },
  chair: { label: "Sedia", w: 0.45, d: 0.45 },
  bed_double: { label: "Letto matrimoniale", w: 1.7, d: 2.1 },
  bed_single: { label: "Letto singolo", w: 1.0, d: 1.9 },
  nightstand: { label: "Comodino", w: 0.4, d: 0.4 },
  wardrobe: { label: "Armadio", w: 1.6, d: 0.6 },
  desk: { label: "Scrivania", w: 1.2, d: 0.6 },
  bookcase: { label: "Libreria", w: 1.2, d: 0.35 },
  rug: { label: "Tappeto", w: 2.2, d: 1.5 },
  plant: { label: "Pianta", w: 0.5, d: 0.5 },
  lamp: { label: "Lampada", w: 0.4, d: 0.4 },
  counter: { label: "Cucina (piano)", w: 2.4, d: 0.65 },
  fridge: { label: "Frigorifero", w: 0.65, d: 0.65 },
  island: { label: "Isola", w: 1.8, d: 0.8 },
  bathtub: { label: "Vasca", w: 1.7, d: 0.8 },
  shower: { label: "Doccia", w: 0.9, d: 0.9 },
  toilet: { label: "WC", w: 0.45, d: 0.7 },
  vanity: { label: "Lavabo", w: 0.7, d: 0.5 },
  washer: { label: "Lavatrice", w: 0.65, d: 0.65 },
  car: { label: "Auto", w: 1.1, d: 2.4 },
  shelf: { label: "Scaffale", w: 1.6, d: 0.4 },
  tree: { label: "Albero", w: 0.9, d: 0.9, outdoor: true },
  bush: { label: "Cespuglio", w: 0.6, d: 0.6, outdoor: true },
  pond: { label: "Laghetto", w: 1.6, d: 1.2, outdoor: true },
  patio_table: { label: "Tavolo esterno", w: 0.9, d: 0.9, outdoor: true },
  boiler: { label: "Caldaia", w: 0.6, d: 0.6 },
  rack: { label: "Quadro / rack", w: 0.6, d: 1.0 },
};

export const FURNITURE_TYPES = Object.keys(FURNITURE_CATALOG) as FurnitureType[];

/** Ingombro reale dopo la rotazione. */
export function furnitureFootprint(f: Pick<PlanFurniture, "type" | "rot">): { w: number; d: number } {
  const c = FURNITURE_CATALOG[f.type];
  return f.rot % 2 ? { w: c.d, d: c.w } : { w: c.w, d: c.d };
}

function clampFurniture(f: PlanFurniture, room: Pick<PlanRoom, "w" | "h">): PlanFurniture {
  const { w, d } = furnitureFootprint(f);
  const cx = w >= room.w ? room.w / 2 : Math.min(room.w - w / 2, Math.max(w / 2, f.x));
  const cy = d >= room.h ? room.h / 2 : Math.min(room.h - d / 2, Math.max(d / 2, f.y));
  return { ...f, x: Math.round(cx * 100) / 100, y: Math.round(cy * 100) / 100 };
}

/** Arredo di partenza di una stanza (si usa finché non lo modifichi). */
export function defaultFurniture(room: Pick<PlanRoom, "id" | "kind" | "w" | "h">): PlanFurniture[] {
  const { w, h, kind } = room;
  const out: PlanFurniture[] = [];
  const put = (type: FurnitureType, x: number, y: number, rot = 0) =>
    out.push(clampFurniture({ id: `d-${room.id}-${out.length}`, type, x, y, rot }, room));
  switch (kind) {
    case "living":
      put("rug", w / 2, h / 2, 1);
      put("tv", 0.3, h / 2, 3);
      put("sofa", w - 0.6, h / 2, 1);
      put("coffee_table", w / 2, h / 2, 1);
      if (w >= 4) put("plant", w - 0.4, 0.4);
      if (h >= 3) put("lamp", w - 0.35, h - 0.35);
      if (w >= 5 && h >= 4) put("bookcase", w / 2, 0.25);
      break;
    case "cucina":
      if (w >= 2.8) put("counter", 1.5, 0.4);
      else put("counter", w / 2, 0.4);
      if (w >= 3.6) put("fridge", w - 0.5, 0.4);
      if (w >= 4 && h >= 3) put("island", w / 2, h - 0.8);
      if (w >= 4 && h >= 3.8) put("dining_table", w / 2, h - 2.0);
      break;
    case "bagno":
      if (w >= 1.9) put("bathtub", w / 2, 0.5);
      else put("shower", w / 2, 0.5);
      put("toilet", w - 0.4, h - 0.45, 2);
      if (w >= 2.5) put("vanity", 0.45, h - 0.35, 2);
      break;
    case "camera":
      put("rug", w / 2, 1.9);
      put("bed_double", w / 2, 1.1);
      put("nightstand", w / 2 - 1.2, 0.3);
      if (w >= 4) put("nightstand", w / 2 + 1.2, 0.3);
      if (w >= 4) put("wardrobe", w - 0.35, h / 2 + 0.5, 1);
      break;
    case "cameretta":
      put("rug", w / 2, h - 1.1);
      put("bed_single", 0.65, 1.0);
      if (w >= 3) put("desk", w - 0.35, h - 1.0, 1);
      if (w >= 3) put("chair", w - 1.0, h - 1.0, 3);
      break;
    case "garage":
      if (w >= h) put("car", w / 2, h / 2, 1);
      else put("car", w / 2, h / 2, 0);
      if (w >= 4) put("shelf", w / 2, 0.25);
      break;
    case "lavanderia":
      put("washer", 0.5, 0.5);
      if (w >= 2.5) put("washer", 1.2, 0.5);
      break;
    case "tecnico":
      put("rack", 0.45, h / 2);
      if (w >= 2) put("boiler", w - 0.5, 0.5);
      break;
    case "giardino":
      put("pond", w * 0.62, h * 0.5);
      put("tree", 0.7, 0.7);
      if (w >= 4) put("tree", w - 0.7, h - 0.8);
      if (w >= 3) put("bush", w * 0.3, h - 0.4);
      if (w >= 4) put("patio_table", w * 0.3, h * 0.45);
      break;
    case "balcone":
      put("patio_table", w / 2, h / 2);
      put("chair", w / 2 - 0.7, h / 2, 3);
      put("chair", w / 2 + 0.7, h / 2, 1);
      put("plant", 0.35, 0.35);
      break;
    default:
      put("plant", w / 2, h / 2);
  }
  return out;
}

export function roomFurniture(room: PlanRoom): PlanFurniture[] {
  return room.furniture ?? defaultFurniture(room);
}

function withFurniture(plan: HousePlan, roomId: string, fn: (list: PlanFurniture[], room: PlanRoom) => PlanFurniture[]): HousePlan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const next = fn(roomFurniture(room).map((f) => ({ ...f })), room).slice(0, 60);
  return updateRoom(plan, roomId, { furniture: next });
}

export function addFurniture(plan: HousePlan, roomId: string, type: FurnitureType): HousePlan {
  return withFurniture(plan, roomId, (list, room) => {
    const jitter = (list.length % 4) * 0.3;
    const f: PlanFurniture = { id: `f-${type}-${Date.now().toString(36)}${list.length}`, type, x: room.w / 2 + jitter, y: room.h / 2 + jitter, rot: 0 };
    return [...list, clampFurniture(f, room)];
  });
}

export function updateFurniture(plan: HousePlan, roomId: string, furnitureId: string, patch: Partial<Pick<PlanFurniture, "x" | "y" | "rot">>): HousePlan {
  return withFurniture(plan, roomId, (list, room) => list.map((f) => (f.id === furnitureId ? clampFurniture({ ...f, ...patch, rot: patch.rot == null ? f.rot : ((patch.rot % 4) + 4) % 4 }, room) : f)));
}

export function moveFurniture(plan: HousePlan, roomId: string, furnitureId: string, dx: number, dy: number): HousePlan {
  const room = plan.rooms.find((r) => r.id === roomId);
  const cur = room ? roomFurniture(room).find((f) => f.id === furnitureId) : undefined;
  if (!cur) return plan;
  return updateFurniture(plan, roomId, furnitureId, { x: cur.x + dx, y: cur.y + dy });
}

export function rotateFurniture(plan: HousePlan, roomId: string, furnitureId: string): HousePlan {
  const room = plan.rooms.find((r) => r.id === roomId);
  const cur = room ? roomFurniture(room).find((f) => f.id === furnitureId) : undefined;
  if (!cur) return plan;
  return updateFurniture(plan, roomId, furnitureId, { rot: cur.rot + 1 });
}

export function removeFurniture(plan: HousePlan, roomId: string, furnitureId: string): HousePlan {
  return withFurniture(plan, roomId, (list) => list.filter((f) => f.id !== furnitureId));
}

/** Torna all'arredo predefinito del tipo di stanza. */
export function resetFurniture(plan: HousePlan, roomId: string): HousePlan {
  return updateRoom(plan, roomId, { furniture: undefined });
}
