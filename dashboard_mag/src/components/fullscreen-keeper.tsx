"use client";

import { useEffect } from "react";
import {
  exitedBySystem,
  FULLSCREEN_DECIDE_MS,
  isFullscreenWanted,
  setFullscreenWanted,
} from "@/lib/fullscreen-keeper";

/** Gesti che il browser accetta come «azione di chi usa il tablet» per entrare a schermo intero. */
const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;

/**
 * Se lo schermo intero era voluto e il sistema lo ha tolto (si è usciti dall'app, lo schermo si è spento),
 * lo rimette al primo tocco dopo il rientro. Il tocco funziona anche per quello che c'è sotto.
 * Se invece l'ha tolto chi usa il tablet, non lo rimette.
 */
export function FullscreenKeeper() {
  useEffect(() => {
    if (typeof document === "undefined" || !document.fullscreenEnabled) return;

    let armed = false;
    let lastVisibilityChangeAt: number | null = null;
    let hiddenWhileFullscreen = false;
    let decide = 0;

    const onGesture = () => {
      if (!isFullscreenWanted() || document.fullscreenElement) {
        disarm();
        return;
      }
      try {
        // Se non basta (gesto che il browser non accetta) resta in attesa del prossimo tocco.
        void Promise.resolve(document.documentElement.requestFullscreen()).catch(() => undefined);
      } catch {
        // ignore
      }
    };
    const arm = () => {
      if (armed || document.fullscreenElement || !isFullscreenWanted()) return;
      armed = true;
      for (const type of GESTURES) window.addEventListener(type, onGesture, { capture: true, passive: true });
    };
    function disarm() {
      if (!armed) return;
      armed = false;
      for (const type of GESTURES) window.removeEventListener(type, onGesture, { capture: true });
    }

    const onVisibility = () => {
      lastVisibilityChangeAt = Date.now();
      if (document.visibilityState === "hidden" && document.fullscreenElement) hiddenWhileFullscreen = true;
      if (document.visibilityState === "visible") arm();
    };
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        // Entrato (o rientrato): ricomincia da capo.
        hiddenWhileFullscreen = false;
        window.clearTimeout(decide);
        disarm();
        return;
      }
      if (!isFullscreenWanted()) return;
      const exitAt = Date.now();
      window.clearTimeout(decide);
      // Il sistema può togliere lo schermo intero un attimo prima o un attimo dopo aver nascosto la pagina: si decide dopo.
      decide = window.setTimeout(() => {
        const bySystem = exitedBySystem({
          exitAt,
          lastVisibilityChangeAt,
          hiddenWhileFullscreen,
          visibleNow: document.visibilityState === "visible",
        });
        hiddenWhileFullscreen = false;
        if (bySystem) arm();
        else setFullscreenWanted(false);
      }, FULLSCREEN_DECIDE_MS);
    };

    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    // Pagina ricaricata (il sistema ha chiuso la vista in secondo piano, o aggiornamento): se era voluto, al primo tocco torna.
    arm();
    return () => {
      window.clearTimeout(decide);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      disarm();
    };
  }, []);

  return null;
}
