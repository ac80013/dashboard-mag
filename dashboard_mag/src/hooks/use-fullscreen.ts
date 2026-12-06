"use client";

import { useCallback, useEffect, useState } from "react";
import { setFullscreenWanted } from "@/lib/fullscreen-keeper";

/**
 * Schermo intero del browser: `supported` è falso dove il browser non lo permette (es. iPhone).
 * Il pulsante ricorda che lo schermo intero è voluto: se il sistema lo toglie (si esce dall'app e si rientra)
 * lo rimette `FullscreenKeeper` al primo tocco. «Esci» lo toglie davvero.
 */
export function useFullscreen() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement));
    setSupported(Boolean(document.fullscreenEnabled));
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) {
      setFullscreenWanted(false);
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    setFullscreenWanted(true);
    void document.documentElement.requestFullscreen().catch(() => setFullscreenWanted(false));
  }, []);

  return { supported, active, toggle };
}
