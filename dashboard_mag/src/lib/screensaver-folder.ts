import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Cartella di foto e video del salvaschermo.
 * Nell'add-on è /media/screensaver (visibile in Home Assistant come cartella "media", anche via Samba).
 */
export function getScreensaverPhotoDir(): string {
  const fromEnv = process.env.SCREENSAVER_PHOTO_DIR?.trim();
  if (fromEnv) return fromEnv;
  if (existsSync("/media")) return "/media/screensaver";
  return path.join(process.cwd(), "data", "screensaver");
}

export const SCREENSAVER_PHOTO_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif"] as const;
export const SCREENSAVER_VIDEO_EXTENSIONS = [".mp4", ".m4v", ".webm", ".mov"] as const;
export const SCREENSAVER_PHOTO_MAX_BYTES = 25 * 1024 * 1024;
export const SCREENSAVER_VIDEO_MAX_BYTES = 150 * 1024 * 1024;

export type ScreensaverMediaKind = "image" | "video";

export function isVideoName(name: string): boolean {
  const ext = path.extname(name).toLowerCase();
  return (SCREENSAVER_VIDEO_EXTENSIONS as readonly string[]).includes(ext);
}

export function hasPhotoExtension(name: string): boolean {
  const ext = path.extname(name).toLowerCase();
  return (SCREENSAVER_PHOTO_EXTENSIONS as readonly string[]).includes(ext);
}

/** Foto o video ammessi. */
export function hasMediaExtension(name: string): boolean {
  return hasPhotoExtension(name) || isVideoName(name);
}

export function mediaKind(name: string): ScreensaverMediaKind {
  return isVideoName(name) ? "video" : "image";
}

export function videoContentType(name: string): string {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".webm") return "video/webm";
  if (ext === ".mov") return "video/quicktime";
  return "video/mp4";
}

/** Nome file sicuro: niente percorsi, niente file nascosti, solo estensioni di foto o video. */
export function isSafePhotoName(name: string | null | undefined): name is string {
  if (!name) return false;
  if (name !== path.basename(name)) return false;
  if (name.startsWith(".") || name.includes("/") || name.includes("\\") || name.includes("\0")) return false;
  return hasMediaExtension(name);
}

/** Pulisce il nome di un file caricato. */
export function sanitizePhotoName(original: string): string {
  const base = path.basename(original.replace(/\\/g, "/"));
  const ext = path.extname(base).toLowerCase();
  const stem = base
    .slice(0, base.length - ext.length)
    .normalize("NFKD")
    .replace(/[^\w\- ]+/g, "_")
    .trim()
    .slice(0, 80);
  return `${stem || "file"}${ext}`;
}
