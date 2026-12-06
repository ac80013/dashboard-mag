/**
 * Formato del file di esportazione (JSON). Contiene dashboard, stanze, pagina Energia e
 * piantina 3D. Non contiene password, token di Home Assistant né le immagini caricate.
 */
export const BACKUP_APP = "dashboard-mag";
export const BACKUP_VERSION = 1;

const DASHBOARD_FIELDS = [
  "name",
  "theme",
  "background",
  "backgroundLight",
  "backgroundDark",
  "layout",
  "widgets",
  "welcomeTitle",
  "welcomeSubtitle",
  "roomCardSize",
] as const;

const ROOM_FIELDS = [
  "name",
  "icon",
  "iconBackgroundColor",
  "floor",
  "layout",
  "widgets",
  "background",
  "welcomeTitle",
  "welcomeSubtitle",
  "temperatureEntityId",
  "humidityEntityId",
] as const;

const ENERGY_STRING_FIELDS = [
  "layout",
  "widgets",
  "background",
  "backgroundLight",
  "backgroundDark",
  "welcomeTitle",
  "welcomeSubtitle",
  "topDeviceIds",
] as const;
const ENERGY_NUMBER_FIELDS = ["costPerKwh", "networkFeesPerDay", "fixedDeliveryCostMonth"] as const;

export type DashboardRow = { id: string } & { [K in (typeof DASHBOARD_FIELDS)[number]]?: string | null };
export type RoomDashboardRow = { areaId: string } & { [K in (typeof ROOM_FIELDS)[number]]?: string | null };
export type EnergyRow = { id: string } & { [K in (typeof ENERGY_STRING_FIELDS)[number]]?: string | null } & {
  [K in (typeof ENERGY_NUMBER_FIELDS)[number]]?: number | null;
};

export type BackupBundle = {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  dashboards: DashboardRow[];
  roomDashboards: RoomDashboardRow[];
  energyDashboards: EnergyRow[];
  housePlan: unknown;
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pickStrings<T extends readonly string[]>(source: Record<string, unknown>, fields: T): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const f of fields) {
    const v = source[f];
    if (typeof v === "string") out[f] = v;
    else if (v === null) out[f] = null;
  }
  return out;
}

function pickNumbers<T extends readonly string[]>(source: Record<string, unknown>, fields: T): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const f of fields) {
    const v = source[f];
    if (typeof v === "number" && Number.isFinite(v)) out[f] = v;
    else if (v === null) out[f] = null;
  }
  return out;
}

export function buildBundle(input: {
  dashboards: Record<string, unknown>[];
  roomDashboards: Record<string, unknown>[];
  energyDashboards: Record<string, unknown>[];
  housePlan: unknown;
}): BackupBundle {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    dashboards: input.dashboards.map((d) => ({ id: String(d.id), ...pickStrings(d, DASHBOARD_FIELDS) })),
    roomDashboards: input.roomDashboards.map((d) => ({ areaId: String(d.areaId), ...pickStrings(d, ROOM_FIELDS) })),
    energyDashboards: input.energyDashboards.map((d) => ({
      id: String(d.id),
      ...pickStrings(d, ENERGY_STRING_FIELDS),
      ...pickNumbers(d, ENERGY_NUMBER_FIELDS),
    })),
    housePlan: input.housePlan,
  };
}

export type ParsedBundle =
  | { ok: true; bundle: BackupBundle }
  | { ok: false; error: string };

/** Controlla un file importato e tiene solo i campi noti. */
export function parseBundle(raw: unknown): ParsedBundle {
  if (!isRecord(raw) || raw.app !== BACKUP_APP) return { ok: false, error: "Non è un file di esportazione di Dashboard MAG." };
  if (typeof raw.version !== "number" || raw.version > BACKUP_VERSION) {
    return { ok: false, error: "File creato da una versione più recente: aggiorna l'app prima di importarlo." };
  }
  const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);
  const dashboards = list(raw.dashboards).filter((d) => typeof d.id === "string" && d.id && typeof d.name === "string");
  const roomDashboards = list(raw.roomDashboards).filter((d) => typeof d.areaId === "string" && d.areaId);
  const energyDashboards = list(raw.energyDashboards).filter((d) => typeof d.id === "string" && d.id);
  return {
    ok: true,
    bundle: buildBundle({ dashboards, roomDashboards, energyDashboards, housePlan: raw.housePlan ?? null }),
  };
}
