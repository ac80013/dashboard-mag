import { createHmac } from "node:crypto";
import { readCookie, safeEqual, signSession, verifySession } from "./session";

/**
 * Accesso «solo caricamento foto» dal telefono: un codice scelto da chi ha la casa (opzione `upload_code`
 * dell'add-on) dà un cookie che vale SOLO per la pagina /carica e per le due API delle foto del salvaschermo.
 * Non apre la dashboard, le impostazioni né altro.
 */
export const UPLOAD_COOKIE = "dashboard_upload";
export const UPLOAD_MIN_CODE_LENGTH = 4;

export function uploadCode(): string {
  return (process.env.UPLOAD_CODE ?? "").trim();
}

export function uploadEnabled(): boolean {
  return uploadCode().length >= UPLOAD_MIN_CODE_LENGTH && (process.env.APP_SECRET ?? "").trim().length > 0;
}

/** Chiave propria del cookie: cambiando il codice, i telefoni già collegati devono rimettere il nuovo. */
function uploadKey(): string {
  return createHmac("sha256", process.env.APP_SECRET ?? "").update(`upload:${uploadCode()}`).digest("hex");
}

export function codeMatches(candidate: string): boolean {
  return uploadEnabled() && safeEqual(candidate.trim(), uploadCode());
}

export function signUploadSession(now = Date.now()): string {
  return signSession(uploadKey(), now);
}

export function uploadAuthorized(request: Request): boolean {
  if (!uploadEnabled()) return false;
  return verifySession(readCookie(request.headers.get("cookie"), UPLOAD_COOKIE), uploadKey());
}
