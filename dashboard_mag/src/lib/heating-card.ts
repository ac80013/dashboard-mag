/**
 * Card «Riscaldamento e clima»: quali zone di pavimento e termosifoni sono accese.
 * Funzioni pure (niente React), così si provano con i test.
 */

export type HeatingKind = "floor" | "radiator" | "split";

export const HEATING_KINDS: readonly HeatingKind[] = ["floor", "radiator", "split"];

/** heating/cooling/running = acceso e al lavoro; idle = acceso ma fermo; off = spento. */
export type HeatingStatus = "heating" | "cooling" | "running" | "idle" | "off" | "unavailable";

export type HeatingEntity = {
  entity_id?: string;
  state?: string;
  attributes?: Record<string, unknown>;
};

export const HEATING_CARD_DEFAULT_WIDTH = 380;
export const HEATING_CARD_DEFAULT_HEIGHT = 300;
export const HEATING_CARD_MIN_WIDTH = 260;
export const HEATING_CARD_MAX_WIDTH = 1000;
export const HEATING_CARD_MIN_HEIGHT = 200;
export const HEATING_CARD_MAX_HEIGHT = 720;

export function clampHeatingCardWidth(value: number): number {
  if (!Number.isFinite(value)) return HEATING_CARD_DEFAULT_WIDTH;
  return Math.min(HEATING_CARD_MAX_WIDTH, Math.max(HEATING_CARD_MIN_WIDTH, Math.round(value)));
}

export function clampHeatingCardHeight(value: number): number {
  if (!Number.isFinite(value)) return HEATING_CARD_DEFAULT_HEIGHT;
  return Math.min(HEATING_CARD_MAX_HEIGHT, Math.max(HEATING_CARD_MIN_HEIGHT, Math.round(value)));
}

export type HeatingTileSize = "small" | "medium" | "large";

export const HEATING_TILE_SIZES: readonly HeatingTileSize[] = ["small", "medium", "large"];

/** Grandezza delle zone scelta dall'utente; se manca o non è valida, media. */
export function normalizeHeatingTileSize(value: unknown): HeatingTileSize {
  return value === "small" || value === "large" ? value : "medium";
}

export function normalizeHeatingKind(value: unknown): HeatingKind | null {
  if (value === "floor" || value === "radiator") return value;
  // Vecchie card salvate con «split»: ora si mostrano come termosifone.
  return value === "split" ? "radiator" : null;
}

/** Entità che sembrano split o condizionatori: gestiti dalla card Clima, non mostrati qui. */
export function looksLikeSplit(entityId: string, friendlyName?: string): boolean {
  const text = `${entityId} ${friendlyName ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return /(split|condiziona|climatizz|aircon|air_con|inverter)/.test(text);
}

/** Tipo proposto dal nome: «pavimento» oppure «termosifone» (predefinito). */
export function guessHeatingKind(entityId: string, friendlyName?: string): HeatingKind {
  const objectId = entityId.includes(".") ? entityId.slice(entityId.indexOf(".") + 1) : entityId;
  const text = `${objectId} ${friendlyName ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/(pavimento|floor|radiante|underfloor|massetto)/.test(text)) return "floor";
  if (/(termosifon|radiator|radiatore|calorifer|testina|valvola|trv)/.test(text)) return "radiator";
  return "radiator";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(",", "."));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function heatingCurrentTemp(entity: HeatingEntity | null | undefined): number | null {
  return num(entity?.attributes?.current_temperature);
}

export function heatingTargetTemp(entity: HeatingEntity | null | undefined): number | null {
  return num(entity?.attributes?.temperature);
}

function domainOf(entity: HeatingEntity): string {
  const id = entity.entity_id ?? "";
  const dot = id.indexOf(".");
  return dot > 0 ? id.slice(0, dot) : "";
}

function climateStatus(entity: HeatingEntity): HeatingStatus {
  const state = (entity.state ?? "").toLowerCase();
  const attrs = entity.attributes ?? {};
  const action = typeof attrs.hvac_action === "string" ? attrs.hvac_action.toLowerCase() : "";
  if (state === "off") return "off";
  if (action === "heating") return "heating";
  if (action === "cooling") return "cooling";
  if (action === "drying" || action === "fan" || action === "defrosting") return "running";
  if (action === "idle") return "idle";
  if (action === "off") return "off";

  // Senza hvac_action (molti split): lo deduco dalla modalità e dalle temperature.
  const current = heatingCurrentTemp(entity);
  const target = heatingTargetTemp(entity);
  if (state === "heat") {
    if (current !== null && target !== null) return current >= target ? "idle" : "heating";
    return "heating";
  }
  if (state === "cool") {
    if (current !== null && target !== null) return current <= target ? "idle" : "cooling";
    return "cooling";
  }
  if (state === "heat_cool" || state === "auto") {
    const low = num(attrs.target_temp_low);
    const high = num(attrs.target_temp_high);
    if (current !== null && low !== null && high !== null) {
      if (current < low) return "heating";
      if (current > high) return "cooling";
      return "idle";
    }
    if (current !== null && target !== null) {
      if (current < target) return "heating";
      if (current > target) return "cooling";
      return "idle";
    }
    return "running";
  }
  if (state === "dry" || state === "fan_only") return "running";
  return "idle";
}

export function heatingStatus(entity: HeatingEntity | null | undefined): HeatingStatus {
  if (!entity || entity.state == null) return "unavailable";
  const state = entity.state.toLowerCase();
  if (state === "unavailable" || state === "unknown" || state === "") return "unavailable";
  if (domainOf(entity) === "climate") return climateStatus(entity);
  if (state === "on" || state === "open" || state === "opening" || state === "heat" || state === "heating") {
    return "heating";
  }
  if (state === "cool" || state === "cooling") return "cooling";
  if (state === "off" || state === "closed" || state === "closing") return "off";
  return "idle";
}

export function isHeatingActive(status: HeatingStatus): boolean {
  return status === "heating" || status === "cooling" || status === "running";
}

export function heatingSummary(statuses: readonly HeatingStatus[]): { active: number; total: number } {
  return { active: statuses.filter(isHeatingActive).length, total: statuses.length };
}

/** Domini di Home Assistant che si possono scegliere nella card. */
export const HEATING_ENTITY_DOMAINS: readonly string[] = [
  "climate",
  "switch",
  "valve",
  "binary_sensor",
  "input_boolean",
];

export function isHeatingEntityId(entityId: string): boolean {
  const dot = entityId.indexOf(".");
  return dot > 0 && HEATING_ENTITY_DOMAINS.includes(entityId.slice(0, dot));
}
