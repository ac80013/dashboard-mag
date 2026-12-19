import { createHmac } from "node:crypto";
import { readCookie, safeEqual, signSession, verifySession } from "./session";

/**
 * Accesso «solo caricamento foto» dal telefono. Il telefono si collega inquadrando il QR che il tablet mostra
 * (Impostazioni → Salvaschermo → Cartella): il QR contiene un gettone firmato. In alternativa, se nelle opzioni
 * dell'add-on c'è `upload_code`, si può scrivere quel codice. In entrambi i casi si ottiene un cookie che vale
 * SOLO per la pagina /carica e per le due API delle foto del salvaschermo: non apre dashboard, impostazioni o comandi.
 */
export const UPLOAD_COOKIE = "dashboard_upload";
export const UPLOAD_MIN_CODE_LENGTH = 4;
export const UPLOAD_MAX_AGE_SEC = 60 * 60 * 24 * 90;

export function uploadCode(): string {
  return (process.env.UPLOAD_CODE ?? "").trim();
}

/** Il codice scritto a mano è facoltativo. */
export function codeEnabled(): boolean {
  return uploadCode().length >= UPLOAD_MIN_CODE_LENGTH && uploadEnabled();
}

export function uploadEnabled(): boolean {
  return (process.env.APP_SECRET ?? "").trim().length > 0;
}

/** Chiave propria: non vale per la dashboard. Se c'è un codice, cambiandolo si scollegano i telefoni già collegati. */
function uploadKey(): string {
  return createHmac("sha256", process.env.APP_SECRET ?? "").update(`upload:${uploadCode()}`).digest("hex");
}

export function codeMatches(candidate: string): boolean {
  return codeEnabled() && safeEqual(candidate.trim(), uploadCode());
}

export function signUploadSession(now = Date.now()): string {
  return signSession(uploadKey(), now);
}

/** Gettone del QR: stessa firma del cookie, scade dopo 90 giorni. */
export function tokenValid(token: string): boolean {
  return uploadEnabled() && verifySession(token, uploadKey());
}

export function uploadAuthorized(request: Request): boolean {
  if (!uploadEnabled()) return false;
  return verifySession(readCookie(request.headers.get("cookie"), UPLOAD_COOKIE), uploadKey());
}

/**
 * Accesso «solo musica» dal telefono (pagina /musica, QR della pagina Musica): cookie a parte,
 * che vale solo per i comandi musicali ammessi in /api/musica/cmd. Non apre foto, dashboard o impostazioni.
 * Il gettone e il cookie portano con sé gli altoparlanti abilitati sul tablet: il telefono vede e comanda solo quelli.
 */
export const MUSIC_COOKIE = "dashboard_music";

type MusicPayload = { exp: number; s: string[] };

function musicKey(): string {
  return createHmac("sha256", process.env.APP_SECRET ?? "").update("music:").digest("hex");
}

function musicSignature(payload: string): string {
  return createHmac("sha256", musicKey()).update(payload).digest("base64url");
}

/** `allowed` vuoto = tutti gli altoparlanti (come sul tablet quando non ne ha scelti). */
export function signMusicSession(allowed: string[] = [], now = Date.now()): string {
  const s = allowed.filter((id) => typeof id === "string" && id.length > 0 && id.length <= 200).slice(0, 64);
  const payload = Buffer.from(JSON.stringify({ exp: now + UPLOAD_MAX_AGE_SEC * 1000, s } satisfies MusicPayload)).toString("base64url");
  return `${payload}.${musicSignature(payload)}`;
}

function parseMusicToken(token: string, now = Date.now()): MusicPayload | null {
  if (!uploadEnabled() || !token) return null;
  const at = token.lastIndexOf(".");
  if (at <= 0) return null;
  const payload = token.slice(0, at);
  if (!safeEqual(token.slice(at + 1), musicSignature(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<MusicPayload>;
    if (typeof data.exp !== "number" || data.exp <= now) return null;
    const s = Array.isArray(data.s) ? data.s.filter((id): id is string => typeof id === "string") : [];
    return { exp: data.exp, s };
  } catch {
    return null;
  }
}

export function musicTokenValid(token: string): boolean {
  return parseMusicToken(token) != null;
}

/** Altoparlanti scelti nel gettone del QR (per rifirmare il cookie). */
export function musicTokenSpeakers(token: string): string[] {
  return parseMusicToken(token)?.s ?? [];
}

/** Cookie della musica valido? Se sì, gli altoparlanti ammessi (lista vuota = tutti). */
export function musicSession(request: Request): { allowed: string[] } | null {
  const parsed = parseMusicToken(readCookie(request.headers.get("cookie"), MUSIC_COOKIE));
  return parsed ? { allowed: parsed.s } : null;
}

export function musicAuthorized(request: Request): boolean {
  return musicSession(request) != null;
}
