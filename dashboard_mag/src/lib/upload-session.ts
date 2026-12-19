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
