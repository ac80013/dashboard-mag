"use client";

import { useEffect, useSyncExternalStore } from "react";
import { withBasePath } from "@/lib/base-path";

/**
 * Lato browser della modalità cliente (vedi owner-pin.ts).
 * Il PIN vive sul server; qui teniamo solo lo stato e il token temporaneo di questo dispositivo.
 */

const TOKEN_KEY = "dashboard.ownerToken";
const EXPIRES_KEY = "dashboard.ownerTokenExpires";
const EVENT = "owner-state-changed";

export type OwnerState = {
  /** false finché il server non ha risposto. */
  loaded: boolean;
  pinSet: boolean;
  unlocked: boolean;
};

let state: OwnerState = { loaded: false, pinSet: false, unlocked: true };
let inflight: Promise<void> | null = null;

function emit() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

function setState(next: OwnerState) {
  if (next.loaded === state.loaded && next.pinSet === state.pinSet && next.unlocked === state.unlocked) return;
  state = next;
  emit();
}

export function getOwnerToken(): string {
  if (typeof window === "undefined") return "";
  try {
    const token = window.localStorage.getItem(TOKEN_KEY) ?? "";
    const exp = Number(window.localStorage.getItem(EXPIRES_KEY) ?? "0");
    if (token && exp > Date.now()) return token;
    if (token) {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(EXPIRES_KEY);
    }
  } catch {
    // ignore
  }
  return "";
}

function storeToken(token: string | null, expiresAt?: number | null) {
  if (typeof window === "undefined") return;
  try {
    if (token && expiresAt) {
      window.localStorage.setItem(TOKEN_KEY, token);
      window.localStorage.setItem(EXPIRES_KEY, String(expiresAt));
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(EXPIRES_KEY);
    }
  } catch {
    // ignore
  }
}

/** Legge dal server se c'è un PIN e se questo dispositivo è sbloccato. */
export function refreshOwnerState(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(withBasePath("/api/owner"), { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { pinSet?: boolean; unlocked?: boolean };
      const pinSet = Boolean(data.pinSet);
      const unlocked = !pinSet || Boolean(data.unlocked);
      if (pinSet && !unlocked) storeToken(null);
      setState({ loaded: true, pinSet, unlocked });
    } catch {
      // offline: lasciamo lo stato com'è
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export type UnlockResult = { ok: true } | { ok: false; code: "wrong_pin" | "rate_limited" | "error"; retryAfterSec?: number };

export async function unlockOwner(pin: string): Promise<UnlockResult> {
  try {
    const res = await fetch(withBasePath("/api/owner"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unlock", pin }),
    });
    const data = (await res.json().catch(() => ({}))) as { token?: string | null; expiresAt?: number | null; retryAfterSec?: number };
    if (res.ok) {
      storeToken(data.token ?? null, data.expiresAt ?? null);
      setState({ loaded: true, pinSet: true, unlocked: true });
      return { ok: true };
    }
    if (res.status === 429) return { ok: false, code: "rate_limited", retryAfterSec: data.retryAfterSec };
    if (res.status === 401) return { ok: false, code: "wrong_pin" };
  } catch {
    // ignore
  }
  return { ok: false, code: "error" };
}

/** Blocca questo dispositivo (il PIN sul server resta). */
export function lockOwner(): void {
  storeToken(null);
  if (state.pinSet) setState({ loaded: true, pinSet: true, unlocked: false });
}

/** Imposta o cambia il PIN (il dispositivo deve essere sbloccato, oppure non deve esserci un PIN). */
export async function savePin(pin: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(withBasePath("/api/owner"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set", pin }),
    });
    const data = (await res.json().catch(() => ({}))) as { token?: string | null; expiresAt?: number | null; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? "error" };
    storeToken(data.token ?? null, data.expiresAt ?? null);
    setState({ loaded: true, pinSet: true, unlocked: true });
    return { ok: true };
  } catch {
    return { ok: false, error: "error" };
  }
}

export async function removePin(): Promise<boolean> {
  try {
    const res = await fetch(withBasePath("/api/owner"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear" }),
    });
    if (!res.ok) return false;
    storeToken(null);
    setState({ loaded: true, pinSet: false, unlocked: true });
    return true;
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

function getSnapshot(): OwnerState {
  return state;
}

const SERVER_STATE: OwnerState = { loaded: false, pinSet: false, unlocked: true };

/** Stato della modalità cliente; la prima volta interroga il server. */
export function useOwnerState(): OwnerState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => SERVER_STATE);
  useEffect(() => {
    if (!getSnapshot().loaded) void refreshOwnerState();
  }, []);
  return snapshot;
}

/** true se serve il PIN per modificare (PIN impostato e dispositivo bloccato). Letta al momento del click. */
export function ownerNeedsPin(): boolean {
  return state.pinSet && !state.unlocked;
}
