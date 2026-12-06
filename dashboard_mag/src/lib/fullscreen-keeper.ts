/**
 * Schermo intero che resta voluto anche quando il sistema lo toglie.
 *
 * Android e iOS tolgono lo schermo intero della pagina quando l'app va in secondo piano (o lo schermo si spegne),
 * e un sito non può rimetterlo da solo: serve un gesto di chi usa il tablet. Qui si ricorda che era voluto e,
 * se a toglierlo è stato il sistema (non chi usa il tablet con un gesto o con «Esci dallo schermo intero»),
 * si rimette al primo tocco dopo il rientro.
 */

export const FULLSCREEN_WANTED_KEY = "dashboard.fullscreenWanted";

/** Dopo la fine dello schermo intero si aspetta questo tempo prima di decidere chi l'ha tolto. */
export const FULLSCREEN_DECIDE_MS = 700;
/** Una fine dello schermo intero a questa distanza da un cambio di visibilità della pagina l'ha tolta il sistema. */
export const FULLSCREEN_VISIBILITY_GRACE_MS = 1500;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function isFullscreenWanted(): boolean {
  try {
    return storage()?.getItem(FULLSCREEN_WANTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setFullscreenWanted(on: boolean): void {
  try {
    const store = storage();
    if (!store) return;
    if (on) store.setItem(FULLSCREEN_WANTED_KEY, "1");
    else store.removeItem(FULLSCREEN_WANTED_KEY);
  } catch {
    // ignore
  }
}

/**
 * Chi ha tolto lo schermo intero: il sistema (l'app è andata in secondo piano, lo schermo si è spento) oppure
 * chi usa il tablet (gesto dal bordo, tasto indietro, Esc, pulsante). Il sistema lascia traccia: la pagina
 * cambia visibilità subito prima o subito dopo, oppure è già nascosta.
 */
export function exitedBySystem(input: {
  /** Istante in cui è finito lo schermo intero. */
  exitAt: number;
  /** Ultimo cambio di visibilità della pagina (nascosta o di nuovo visibile), se c'è stato. */
  lastVisibilityChangeAt: number | null;
  /** La pagina è andata in secondo piano mentre era a schermo intero. */
  hiddenWhileFullscreen: boolean;
  /** La pagina è visibile adesso. */
  visibleNow: boolean;
}): boolean {
  if (input.hiddenWhileFullscreen || !input.visibleNow) return true;
  if (input.lastVisibilityChangeAt == null) return false;
  return Math.abs(input.exitAt - input.lastVisibilityChangeAt) <= FULLSCREEN_VISIBILITY_GRACE_MS;
}
