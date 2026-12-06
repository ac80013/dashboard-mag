import { existsSync } from "node:fs";
import path from "node:path";
import { CARD_ART_DEFS, isCardArtState } from "@/lib/card-art";

/**
 * Cartella delle immagini delle card. Nell'add-on è /data/card-art (sempre scrivibile e conservata
 * negli aggiornamenti; /media non è montata nell'add-on e dà «permission denied»).
 */
export function getCardArtDir(): string {
  const fromEnv = process.env.CARD_ART_DIR?.trim();
  if (fromEnv) return fromEnv;
  if (existsSync("/data")) return "/data/card-art";
  return path.join(process.cwd(), "data", "card-art");
}

/**
 * Immagini predefinite, incluse nell'add-on (cartella public/card-art-default): ci sono già per ogni cliente.
 * Quelle caricate in Impostazioni → Immagini card le sostituiscono.
 */
export function getCardArtDefaultDir(): string {
  return path.join(process.cwd(), "public", "card-art-default");
}

export const CARD_ART_EXTENSIONS = [".png", ".webp", ".jpg", ".jpeg"] as const;
export const CARD_ART_MAX_BYTES = 12 * 1024 * 1024;

/** `luce-on.png` → { kind: "luce", state: "on" }; null se il nome non è di una immagine prevista. */
export function parseCardArtFile(name: string): { kind: string; state: string } | null {
  if (name !== path.basename(name) || name.startsWith(".")) return null;
  const ext = path.extname(name).toLowerCase();
  if (!(CARD_ART_EXTENSIONS as readonly string[]).includes(ext)) return null;
  const stem = name.slice(0, -ext.length).toLowerCase();
  for (const def of CARD_ART_DEFS) {
    for (const state of def.states) {
      if (stem === `${def.kind}-${state.id}` && isCardArtState(def.kind, state.id)) return { kind: def.kind, state: state.id };
    }
  }
  return null;
}

export function cardArtContentType(name: string): string {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}
