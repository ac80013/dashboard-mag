import { createHmac, randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { safeEqual } from "./session";

/**
 * Modalità cliente: un PIN unico, salvato sul server, che blocca le Impostazioni e le
 * modifiche alla configurazione su TUTTI i dispositivi. Senza PIN non cambia nulla.
 *
 * Dopo aver inserito il PIN il server consegna un token firmato (scade dopo OWNER_TOKEN_TTL_MS);
 * il browser lo rimanda nell'intestazione `x-owner-token`. Cambiare o togliere il PIN
 * invalida tutti i token già emessi.
 */

import { OWNER_TOKEN_HEADER } from "./owner-header";
export { OWNER_TOKEN_HEADER };
export const OWNER_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
export const PIN_MIN = 4;
export const PIN_MAX = 12;

type PinRecord = { salt: string; hash: string };

function dataDir(): string {
  return (
    process.env.OWNER_PIN_DIR?.trim() ||
    process.env.HOUSE_PLAN_DIR?.trim() ||
    (existsSync("/data") ? "/data" : path.join(process.cwd(), "data"))
  );
}

function pinFile(): string {
  return path.join(dataDir(), "owner-pin.json");
}

function hashPin(pin: string, salt: string): string {
  return scryptSync(pin, salt, 32).toString("hex");
}

function readRecord(): PinRecord | null {
  try {
    const data = JSON.parse(readFileSync(pinFile(), "utf8")) as Partial<PinRecord>;
    if (typeof data.salt === "string" && typeof data.hash === "string" && data.salt && data.hash) {
      return { salt: data.salt, hash: data.hash };
    }
  } catch {
    // nessun PIN
  }
  return null;
}

export function validPinFormat(pin: unknown): pin is string {
  return typeof pin === "string" && pin.length >= PIN_MIN && pin.length <= PIN_MAX && /^[0-9A-Za-z]+$/.test(pin);
}

export function isPinSet(): boolean {
  return readRecord() !== null;
}

export function setPin(pin: string): void {
  const salt = randomBytes(16).toString("hex");
  const record: PinRecord = { salt, hash: hashPin(pin, salt) };
  const file = pinFile();
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(record), { encoding: "utf8", mode: 0o600 });
  renameSync(tmp, file);
}

export function clearPin(): void {
  rmSync(pinFile(), { force: true });
}

export function checkPin(pin: string): boolean {
  const record = readRecord();
  if (!record) return false;
  return safeEqual(hashPin(pin, record.salt), record.hash);
}

function tokenKey(record: PinRecord): string {
  return `owner:${record.hash}`;
}

export function issueOwnerToken(now = Date.now()): { token: string; expiresAt: number } | null {
  const record = readRecord();
  if (!record) return null;
  const expiresAt = now + OWNER_TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp: expiresAt, n: randomBytes(6).toString("hex") })).toString("base64url");
  const sig = createHmac("sha256", tokenKey(record)).update(payload).digest("base64url");
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifyOwnerToken(token: string, now = Date.now()): boolean {
  const record = readRecord();
  if (!record || !token) return false;
  const splitAt = token.lastIndexOf(".");
  if (splitAt <= 0) return false;
  const payload = token.slice(0, splitAt);
  const sig = token.slice(splitAt + 1);
  const expected = createHmac("sha256", tokenKey(record)).update(payload).digest("base64url");
  if (!safeEqual(sig, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof data.exp === "number" && data.exp > now;
  } catch {
    return false;
  }
}

/** true se non c'è PIN (modalità cliente spenta) oppure la richiesta porta un token valido. */
export function ownerAllowed(request: Request): boolean {
  if (!isPinSet()) return true;
  return verifyOwnerToken(request.headers.get(OWNER_TOKEN_HEADER) ?? "");
}

/**
 * Da chiamare all'inizio di ogni operazione che cambia la configurazione.
 * Restituisce una risposta 403 se la modalità cliente è attiva e il dispositivo è bloccato.
 */
export function requireOwner(request: Request): NextResponse | null {
  if (ownerAllowed(request)) return null;
  return NextResponse.json({ error: "Locked", code: "owner_locked" }, { status: 403 });
}
