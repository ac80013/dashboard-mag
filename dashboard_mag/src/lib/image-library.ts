import { accessSync, constants, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

function isWritableDir(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true });
    accessSync(dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Cartella delle immagini caricate per sfondi e icone delle card.
 * Preferita: /media/dashboard-images (visibile in Home Assistant come cartella "media").
 * Se l'app non può scrivere lì, si usa /data/dashboard-images (sempre scrivibile, resta dopo gli aggiornamenti).
 */
export function getImageLibraryDir(): string {
  const fromEnv = process.env.DASHBOARD_IMAGE_DIR?.trim();
  if (fromEnv) return fromEnv;
  if (existsSync("/media") && isWritableDir("/media/dashboard-images")) return "/media/dashboard-images";
  if (existsSync("/data") && isWritableDir("/data/dashboard-images")) return "/data/dashboard-images";
  return path.join(process.cwd(), "data", "dashboard-images");
}

export const IMAGE_LIBRARY_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif"] as const;
export const IMAGE_LIBRARY_MAX_BYTES = 20 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

export function imageContentType(name: string): string {
  return CONTENT_TYPES[path.extname(name).toLowerCase()] ?? "application/octet-stream";
}

export function hasImageExtension(name: string): boolean {
  return (IMAGE_LIBRARY_EXTENSIONS as readonly string[]).includes(path.extname(name).toLowerCase());
}

export function isSafeImageName(name: string | null | undefined): name is string {
  if (!name) return false;
  if (name !== path.basename(name)) return false;
  if (name.startsWith(".") || name.includes("/") || name.includes("\\") || name.includes("\0")) return false;
  return hasImageExtension(name);
}

export function sanitizeImageName(original: string): string {
  const base = path.basename(original.replace(/\\/g, "/"));
  const ext = path.extname(base).toLowerCase();
  const stem = base
    .slice(0, base.length - ext.length)
    .normalize("NFKD")
    .replace(/[^\w\- ]+/g, "_")
    .trim()
    .slice(0, 80);
  return `${stem || "immagine"}${ext}`;
}

/** Controllo semplice: un SVG è un file di testo che contiene un elemento <svg>. */
export function looksLikeSvg(bytes: Buffer): boolean {
  const head = bytes.subarray(0, 4096).toString("utf8").toLowerCase();
  return head.includes("<svg");
}

/** Indirizzo da salvare nella configurazione di una card (senza percorso base). */
export function libraryImageUrl(name: string): string {
  return `/api/library/image?name=${encodeURIComponent(name)}`;
}
