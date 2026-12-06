import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type StoredDeviceLayout = {
  id: string;
  name: string;
  width: number;
  height: number;
  dashboardId: string;
  updatedAt: string;
  entries: Record<string, string>;
};

const MAX_LAYOUTS = 200;
const MAX_ENTRIES = 600;
const MAX_VALUE_LENGTH = 20_000;
const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

function dataDir(): string {
  return (
    process.env.OWNER_PIN_DIR?.trim() ||
    process.env.HOUSE_PLAN_DIR?.trim() ||
    (existsSync("/data") ? "/data" : path.join(process.cwd(), "data"))
  );
}

function file(): string {
  return path.join(dataDir(), "device-layouts.json");
}

export function isValidDeviceId(id: unknown): id is string {
  return typeof id === "string" && ID_RE.test(id);
}

/** Una sola disposizione per dashboard, uguale per tutti: `shared-<id della dashboard>`. */
export function isSharedLayoutId(id: unknown): id is string {
  return isValidDeviceId(id) && id.startsWith("shared-");
}

/** Solo le chiavi delle posizioni delle card, e non l'avviso già visto. */
export function isLayoutKey(key: string): boolean {
  return key.startsWith("dashboard.floating") && !key.includes("Seen") && key.length < 300;
}

export async function readDeviceLayouts(): Promise<StoredDeviceLayout[]> {
  try {
    const parsed = JSON.parse(await readFile(file(), "utf8")) as unknown;
    // Le disposizioni «per dispositivo» delle versioni vecchie non servono più: si ignorano (e spariscono al primo salvataggio).
    return Array.isArray(parsed) ? (parsed as StoredDeviceLayout[]).filter((d) => isSharedLayoutId(d?.id)) : [];
  } catch {
    return [];
  }
}

async function writeDeviceLayouts(list: StoredDeviceLayout[]): Promise<void> {
  await mkdir(dataDir(), { recursive: true });
  const tmp = `${file()}.tmp`;
  await writeFile(tmp, JSON.stringify(list), "utf8");
  await rename(tmp, file());
}

export function sanitizeEntries(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isLayoutKey(key) || typeof value !== "string" || value.length > MAX_VALUE_LENGTH) continue;
    out[key] = value;
    count += 1;
    if (count > MAX_ENTRIES) return null;
  }
  return out;
}

export async function saveDeviceLayout(layout: StoredDeviceLayout): Promise<void> {
  const list = (await readDeviceLayouts()).filter((d) => d.id !== layout.id);
  list.push(layout);
  list.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  await writeDeviceLayouts(list.slice(0, MAX_LAYOUTS));
}
