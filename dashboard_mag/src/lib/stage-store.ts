import { useLayoutEffect, useSyncExternalStore } from "react";
import { normalizeStage, type StageSize } from "@/lib/screen-stage";

/**
 * Tela in uso su questo dispositivo, la stessa per tutte le pagine.
 *
 * La dashboard conosce la tela (la legge dal server) e la scrive qui; il guscio dell'app la legge e ingrandisce
 * o rimpicciolisce tutte le pagine nello stesso modo. Si ricorda anche nel browser, così le altre pagine
 * nascono già della misura giusta anche aprendole per prime.
 */

const STORAGE_KEY = "dashboard.stage.current.v1";

export type StageState = {
  stage: StageSize | null;
  /** La misura giusta non è ancora arrivata: la pagina resta invisibile per non mostrare un salto. */
  hidden: boolean;
};

const SERVER_STATE: StageState = { stage: null, hidden: false };

let state: StageState = SERVER_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function load(): void {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const stage = raw ? normalizeStage(JSON.parse(raw)) : null;
    if (stage) state = { ...state, stage };
  } catch {
    // Archivio non disponibile: si riparte senza tela ricordata.
  }
}

export function getStageState(): StageState {
  load();
  return state;
}

export function getServerStageState(): StageState {
  return SERVER_STATE;
}

export function subscribeStage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function sameStage(a: StageSize | null, b: StageSize | null): boolean {
  return a === b || (a != null && b != null && a.w === b.w && a.h === b.h);
}

/** Imposta la tela di questo dispositivo. Una tela nulla non cancella quella ricordata. */
export function setGlobalStage(stage: StageSize | null): void {
  const next = normalizeStage(stage);
  if (!next) return;
  load();
  if (sameStage(state.stage, next)) return;
  state = { ...state, stage: next };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Archivio non disponibile: vale solo finché la pagina è aperta.
  }
  emit();
}

export function setStageHidden(hidden: boolean): void {
  load();
  if (state.hidden === hidden) return;
  state = { ...state, hidden };
  emit();
}

/** Tela e stato di questo dispositivo, aggiornati quando cambiano. */
export function useGlobalStage(): StageState {
  return useSyncExternalStore(subscribeStage, getStageState, getServerStageState);
}

/** La pagina si tiene invisibile finché `hidden` è vero (prima del primo disegno, senza lampeggi). */
export function useStageHidden(hidden: boolean): void {
  useLayoutEffect(() => {
    setStageHidden(hidden);
  }, [hidden]);
  useLayoutEffect(() => () => setStageHidden(false), []);
}

/** Solo per i test. */
export function resetStageStoreForTests(): void {
  state = SERVER_STATE;
  loaded = false;
  listeners.clear();
}
