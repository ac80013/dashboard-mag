const STORAGE_KEY_EDIT_MODE_ALLOWED = "dashboard.editModeAllowed";

/** Se la modalità modifica è consentita su questo dispositivo (matita visibile). Predefinito: sì. */
export function getEditModeAllowed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const v = localStorage.getItem(STORAGE_KEY_EDIT_MODE_ALLOWED);
    if (v === null) return true;
    return v === "1" || v === "true";
  } catch {
    return true;
  }
}

export function setEditModeAllowed(allowed: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY_EDIT_MODE_ALLOWED, allowed ? "1" : "0");
  } catch {
    // ignore
  }
}

/** Ora in cui compare lo slot serale dei compiti (0–23). Predefinito 13. */
const STORAGE_KEY_EVENING_HOUR = "dashboard.tasks.eveningHour";

export function getEveningHour(): number {
  if (typeof window === "undefined") return 13;
  try {
    const v = localStorage.getItem(STORAGE_KEY_EVENING_HOUR);
    if (v === null) return 13;
    const n = parseInt(v);
    return isNaN(n) ? 13 : Math.max(0, Math.min(23, n));
  } catch {
    return 13;
  }
}

export function setEveningHour(hour: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_EVENING_HOUR, String(Math.max(0, Math.min(23, hour))));
  } catch {
    // ignore
  }
}
