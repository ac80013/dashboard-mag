"use client";

import { useEffect } from "react";
import { isFullscreenWanted } from "@/lib/fullscreen-keeper";

/** Gesti che il browser accetta come «azione di chi usa il tablet» per entrare a schermo intero. */
const GESTURES = ["pointerup", "touchend", "click", "keydown"] as const;

/**
 * Se lo schermo intero era voluto e finisce (cambio pagina, impostazioni, ricarica, uscita dall'app, schermo spento),
 * lo rimette: subito, se il tocco di chi usa il tablet è ancora valido per il browser, altrimenti al primo tocco dopo.
 * Si smette di volerlo solo con «Esci dallo schermo intero» (vedi useFullscreen).
 */
export function FullscreenKeeper() {
  useEffect(() => {
    if (typeof document === "undefined" || !document.fullscreenEnabled) return;

    let armed = false;

    const request = (): Promise<void> => {
      try {
        return Promise.resolve(document.documentElement.requestFullscreen()).then(() => undefined);
      } catch {
        return Promise.reject(new Error("fullscreen"));
      }
    };
    const onGesture = () => {
      if (!isFullscreenWanted() || document.fullscreenElement) {
        disarm();
        return;
      }
      // Se non basta (gesto che il browser non accetta) resta in attesa del prossimo tocco.
      void request().catch(() => undefined);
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
      if (document.visibilityState === "visible") arm();
    };
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        disarm();
        return;
      }
      if (!isFullscreenWanted()) return;
      // Subito, se il browser considera ancora valido l'ultimo tocco (di solito per qualche secondo)...
      const active = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive;
      if (active) void request().catch(() => arm());
      // ...e in ogni caso pronto al primo tocco successivo.
      arm();
    };

    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    // Pagina ricaricata: se era voluto, al primo tocco torna.
    arm();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      disarm();
    };
  }, []);

  return null;
}
