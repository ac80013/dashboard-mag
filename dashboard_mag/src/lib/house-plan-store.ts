import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_PLAN, sanitizePlan, type HousePlan } from "@/lib/house-plan";

function planFile(): string {
  const dir = process.env.HOUSE_PLAN_DIR?.trim() || (existsSync("/data") ? "/data" : path.join(process.cwd(), "data"));
  return path.join(dir, "house-plan.json");
}

/** Piantina salvata sul server (vuota se non è mai stata creata). */
export async function readHousePlan(): Promise<HousePlan> {
  try {
    const text = await readFile(planFile(), "utf8");
    return sanitizePlan(JSON.parse(text));
  } catch {
    return { ...DEFAULT_PLAN, rooms: [] };
  }
}

export async function writeHousePlan(input: unknown): Promise<HousePlan> {
  const plan = sanitizePlan(input);
  const file = planFile();
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(plan), "utf8");
  await rename(tmp, file);
  return plan;
}
