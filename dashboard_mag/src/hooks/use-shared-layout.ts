"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  applyEntries,
  collectEntries,
  fetchSharedLayout,
  landscapeKeysAreLive,
  planSync,
  publishSharedLayout,
  readAppliedRevision,
  readStageCache,
  shiftLandscapeDown,
  shiftPositionMap,
  writeAppliedRevision,
  writeStageCache,
} from "@/lib/device-layout-sync";
import { isCompanionApp } from "@/lib/ha-chrome";
import { growStageToViewport, stageAllowedFor, stageFromViewport, type StageSize, type Viewport } from "@/lib/screen-stage";
import { setGlobalStage } from "@/lib/stage-store";

const POLL_MS = 30_000;
const AUTOSAVE_MS = 1_500;
/** Se il server non risponde le card si disegnano con le posizioni di questo dispositivo, senza aspettare di più. */
const GIVE_UP_MS = 3_000;
const SETTLE_MS = 4_000;
/** Dopo un tentativo di allungare la tela andato male (il server non risponde) si aspetta prima di riprovare. */
const GROW_RETRY_MS = 10_000;

/**
 * Solo un tablet o un telefono (schermo a tocco, oppure l'app di Home Assistant) allunga la tela: la finestra di
 * un computer che si allarga o si stringe non deve cambiare la tela di tutti gli altri schermi.
 */
export function stageMayGrowHere(env: { userAgent: string; coarsePointer: boolean }): boolean {
  return env.coarsePointer || isCompanionApp(env.userAgent);
}

function readGrowEnv(): { userAgent: string; coarsePointer: boolean } {
  if (typeof window === "undefined") return { userAgent: "", coarsePointer: false };
  let coarsePointer = false;
  try {
    coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  } catch {
    coarsePointer = false;
  }
  return { userAgent: window.navigator.userAgent, coarsePointer };
}

export type SharedLayoutState = {
  /** Si sa cosa c'è sul server (o si è smesso di aspettare): solo adesso le card si possono disegnare. */
  ready: boolean;
  /** Aumenta quando le posizioni di questo dispositivo sono state sostituite da quelle del server. */
  revision: number;
  /** Tela in uso: quella della disposizione condivisa, oppure (finché non c'è) quella del primo schermo orizzontale. */
  stage: StageSize | null;
  /** La tela è già quella condivisa: altrimenti è ancora provvisoria e l'intestazione potrebbe cambiare misura. */
  stageKnown: boolean;
  /** Schermo orizzontale abbastanza grande: la tela è attiva. */
  landscape: boolean;
};

type Core = { ready: boolean; stage: StageSize | null; revision: number };

function snapshotOf(entries: Record<string, string>): string {
  return JSON.stringify(Object.keys(entries).sort().map((key) => [key, entries[key]]));
}

/**
 * Una sola disposizione delle card per dashboard, salvata sul server e uguale su ogni dispositivo e account.
 *
 * - All'apertura (e ogni 30 secondi, e quando si torna sulla pagina) legge il server: se la disposizione è
 *   cambiata la adotta e le card si ridisegnano da sole, senza ricaricare.
 * - Se sul server non c'è ancora niente, la prima disposizione la dà il primo schermo orizzontale che si apre.
 * - In modifica ogni spostamento va sul server dopo un attimo; fuori dalla modifica non si cambia nulla.
 * - Solo uno schermo orizzontale (dove la tela è attiva) pubblica: la disposizione verticale del telefono
 *   resta del telefono.
 */
export function useSharedLayout({
  dashboardId,
  editMode,
  viewport,
}: {
  dashboardId: string | undefined;
  editMode: boolean;
  /** Misura dello schermo; null finché non è stata letta. */
  viewport: Viewport | null;
}): SharedLayoutState {
  const [state, setState] = useState<Core>({ ready: false, stage: null, revision: 0 });
  // Senza una disposizione condivisa si parte dalla misura di questo schermo e la si tiene ferma.
  const provisional = useRef<StageSize | null>(null);
  const landscape = viewport != null && stageAllowedFor(viewport);
  if (provisional.current == null && viewport) provisional.current = stageFromViewport(viewport);
  const currentStage = state.stage ?? provisional.current;
  const editModeRef = useRef(editMode);
  editModeRef.current = editMode;
  const landscapeRef = useRef(landscape);
  landscapeRef.current = landscape;
  const stageRef = useRef(currentStage);
  stageRef.current = currentStage;
  const lastPublished = useRef<string | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const coreRef = useRef(state);
  coreRef.current = state;
  const growing = useRef(false);
  const growRetryAt = useRef(0);
  const pointerDown = useRef(false);

  // La tela in uso vale per tutte le pagine: le altre (stanze, musica, impostazioni…) la leggono da qui.
  const stageW = currentStage?.w;
  const stageH = currentStage?.h;
  useLayoutEffect(() => {
    if (stageW != null && stageH != null) setGlobalStage({ w: stageW, h: stageH });
  }, [stageW, stageH]);

  // Per ogni dashboard si riparte da capo. L'ultima tela conosciuta si legge prima del primo disegno:
  // l'intestazione nasce già della misura giusta, senza aspettare il server.
  useLayoutEffect(() => {
    if (!dashboardId) return;
    lastPublished.current = null;
    provisional.current = null;
    setState({ ready: false, stage: readStageCache(dashboardId), revision: 0 });
  }, [dashboardId]);

  /** Pubblica le posizioni di questo dispositivo. In coda: due salvataggi non si accavallano. */
  const publishNow = useCallback(() => {
    if (!dashboardId) return Promise.resolve();
    const job = chain.current.then(async () => {
      const stage = stageRef.current;
      if (!stage || !landscapeRef.current) return;
      const entries = collectEntries(dashboardId);
      const savedAt = await publishSharedLayout(dashboardId, stage, entries);
      if (!savedAt) return;
      lastPublished.current = snapshotOf(entries);
      writeAppliedRevision(dashboardId, savedAt);
      writeStageCache(dashboardId, stage);
      setState((current) =>
        current.stage && current.stage.w === stage.w && current.stage.h === stage.h
          ? current
          : { ...current, stage }
      );
    });
    chain.current = job.catch(() => undefined);
    return job;
  }, [dashboardId]);

  /**
   * In modifica, su un tablet più alto della tela (4:3 o 16:10 su una tela 16:9), la tela si allunga in basso fino al
   * bordo dello schermo: senza, sotto la fine della tela non si potrebbe mettere niente. Le posizioni sono ancorate
   * al bordo basso, quindi si spostano della stessa misura e le card restano dove sono rispetto all'alto.
   * Prima si salva sul server (tela e posizioni insieme), poi si adotta qui: se il salvataggio non riesce o lo
   * schermo sta girando, qui non cambia niente e si riprova.
   */
  const growStage = useCallback(() => {
    if (!dashboardId || growing.current || pointerDown.current) return;
    if (Date.now() < growRetryAt.current) return;
    growing.current = true;
    const job = chain.current.then(async () => {
      const core = coreRef.current;
      const view = viewportRef.current;
      if (!editModeRef.current || !landscapeRef.current || !core.ready || !core.stage || !view) return;
      if (!stageMayGrowHere(readGrowEnv())) return;
      const grown = growStageToViewport(view, core.stage);
      if (!grown) return;
      if (!landscapeKeysAreLive(dashboardId)) return;
      const delta = grown.h - core.stage.h;
      const entries = shiftPositionMap(collectEntries(dashboardId), delta);
      const savedAt = await publishSharedLayout(dashboardId, grown, entries);
      if (!savedAt) {
        growRetryAt.current = Date.now() + GROW_RETRY_MS;
        return;
      }
      if (!shiftLandscapeDown(dashboardId, delta)) return;
      lastPublished.current = snapshotOf(entries);
      writeAppliedRevision(dashboardId, savedAt);
      writeStageCache(dashboardId, grown);
      // Subito anche nei riferimenti, senza aspettare il ridisegno: un controllo che parte un attimo dopo non deve
      // vedere la tela vecchia con le posizioni già spostate (le sposterebbe una seconda volta).
      stageRef.current = grown;
      coreRef.current = { ...core, stage: grown, revision: core.revision + 1 };
      // Tela e posizioni nuove arrivano insieme: le card si ridisegnano da sole, come per una disposizione dal server.
      setState((current) => ({ ...current, stage: grown, revision: current.revision + 1 }));
    });
    chain.current = job
      .catch(() => undefined)
      .then(() => {
        growing.current = false;
      });
  }, [dashboardId]);

  const sync = useCallback(
    async (signal?: AbortSignal) => {
      if (!dashboardId) return;
      const remote = await fetchSharedLayout(dashboardId, signal);
      if (signal?.aborted) return;
      // Mentre si modifica il server non cambia niente qui: vale quello che si sta facendo.
      if (editModeRef.current) {
        setState((current) => (current.ready ? current : { ...current, ready: true }));
        return;
      }
      const action = planSync({
        remote,
        local: collectEntries(dashboardId),
        appliedRevision: readAppliedRevision(dashboardId),
        landscape: landscapeRef.current && stageRef.current != null,
      });
      switch (action.kind) {
        case "apply": {
          const changed = applyEntries(dashboardId, action.layout.entries);
          writeAppliedRevision(dashboardId, action.layout.updatedAt);
          if (action.layout.stage) writeStageCache(dashboardId, action.layout.stage);
          setState((current) => ({
            ready: true,
            stage: action.layout.stage ?? current.stage,
            revision: changed ? current.revision + 1 : current.revision,
          }));
          // Disposizione di una versione vecchia, senza tela: questo schermo la fissa per tutti.
          if (!action.layout.stage && landscapeRef.current && stageRef.current) void publishNow();
          return;
        }
        case "remember": {
          writeAppliedRevision(dashboardId, action.layout.updatedAt);
          if (action.layout.stage) writeStageCache(dashboardId, action.layout.stage);
          setState((current) => ({ ...current, ready: true, stage: action.layout.stage ?? current.stage }));
          if (!action.layout.stage && landscapeRef.current && stageRef.current) void publishNow();
          return;
        }
        case "seed": {
          setState((current) => (current.ready ? current : { ...current, ready: true }));
          await publishNow();
          return;
        }
        default:
          setState((current) => (current.ready ? current : { ...current, ready: true }));
      }
    },
    [dashboardId, publishNow]
  );

  useEffect(() => {
    if (!dashboardId) return;
    const controller = new AbortController();
    const giveUp = window.setTimeout(() => setState((current) => (current.ready ? current : { ...current, ready: true })), GIVE_UP_MS);
    void sync(controller.signal);
    // Su uno schermo nuovo le card si sistemano da sole dopo la prima lettura: poco dopo si controlla di nuovo,
    // così la prima disposizione arriva sul server subito e non dopo mezzo minuto.
    const soon = window.setTimeout(() => void sync(), SETTLE_MS);
    const timer = window.setInterval(() => void sync(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.clearTimeout(giveUp);
      window.clearTimeout(soon);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [dashboardId, sync]);

  // Una tela che arriva dopo la prima lettura (schermo orizzontale che si apre dopo): ricontrolla subito.
  const hasStage = landscape && currentStage != null;
  useEffect(() => {
    if (hasStage && state.ready) void sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasStage]);

  // Un dito sulle card (si sta spostando una card) non è il momento di ridisegnarle.
  useEffect(() => {
    const down = () => {
      pointerDown.current = true;
    };
    const up = () => {
      pointerDown.current = false;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);

  // Entrando in modifica, o cambiando misura lo schermo, si controlla se la tela deve allungarsi.
  const viewportW = viewport?.width ?? 0;
  const viewportH = viewport?.height ?? 0;
  useEffect(() => {
    if (editMode && state.ready) growStage();
  }, [editMode, state.ready, viewportW, viewportH, stageH, growStage]);

  // In modifica ogni cambiamento va sul server (non serve ricordarsi di premere «Fatto»).
  useEffect(() => {
    if (!editMode || !dashboardId) {
      lastPublished.current = null;
      return;
    }
    const tick = () => {
      if (!landscapeRef.current || !stageRef.current) return;
      // Ripete il controllo: se un tentativo non è riuscito (rete, schermo che gira) riprova da solo.
      growStage();
      const snapshot = snapshotOf(collectEntries(dashboardId));
      if (lastPublished.current === null) {
        lastPublished.current = snapshot;
        return;
      }
      if (snapshot === lastPublished.current) return;
      void publishNow();
    };
    tick();
    const timer = window.setInterval(tick, AUTOSAVE_MS);
    return () => {
      window.clearInterval(timer);
      // Uscendo dalla modifica l'ultimo spostamento non deve restare indietro.
      if (landscapeRef.current && stageRef.current) {
        const snapshot = snapshotOf(collectEntries(dashboardId));
        if (lastPublished.current !== null && snapshot !== lastPublished.current) void publishNow();
      }
    };
  }, [editMode, dashboardId, publishNow, growStage]);

  return {
    ready: state.ready,
    revision: state.revision,
    stage: currentStage,
    stageKnown: state.stage != null,
    landscape,
  };
}
