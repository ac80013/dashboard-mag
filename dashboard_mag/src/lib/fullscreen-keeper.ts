/**
 * Schermo intero che resta voluto anche quando il sistema lo toglie.
 *
 * Lo schermo intero della pagina finisce quando l'app va in secondo piano, quando la pagina si ricarica e,
 * su alcuni tablet, anche cambiando pagina o aprendo le impostazioni. Un sito non può rimetterlo da solo:
 * serve un gesto di chi usa il tablet. Qui si ricorda che era voluto e lo si rimette subito (se il tocco è
 * ancora «fresco») o al primo tocco successivo. Si smette di volerlo solo con «Esci dallo schermo intero».
 */

export const FULLSCREEN_WANTED_KEY = "dashboard.fullscreenWanted";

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
