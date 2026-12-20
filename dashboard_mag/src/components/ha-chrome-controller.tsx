"use client";

import { useEffect } from "react";
import { useHideHaBar } from "@/lib/device-settings";
import { setHaBarHidden, setHaSidebarHidden } from "@/lib/ha-chrome";
import { reportScreenDiag } from "@/lib/screen-diag";

const RETRY_MS = 500;
const RETRY_MAX = 20;
/** Home Assistant può ricostruire la sua pagina (riconnessione, plancia aggiornata) e perdere le regole messe: si ricontrolla. */
const KEEP_MS = 3000;
/** Misure dello schermo per il registro: a pagina assestata e a schermo intero cambiato (si assesta in meno di 2 s). */
const DIAG_START_MS = 6000;
const DIAG_FULLSCREEN_MS = 2200;

function insideFrame(): boolean {
  try {
    return window.frameElement != null;
  } catch {
    return false;
  }
}

/**
 * Nasconde (o rimostra) la barra di Home Assistant sopra la dashboard secondo l'impostazione di questo dispositivo.
 * Fuori da Home Assistant (pagina aperta da sola) non fa niente.
 */
export function HaChromeController() {
  const hide = useHideHaBar();

  useEffect(() => {
    if (!insideFrame()) return;
    let tries = 0;
    let timer = 0;
    // La pagina di Home Assistant può non essere pronta al primo giro: si riprova per qualche secondo.
    const attempt = () => {
      tries += 1;
      if (setHaBarHidden(hide)) {
        setHaSidebarHidden(hide);
        return;
      }
      if (tries >= RETRY_MAX) return;
      timer = window.setTimeout(attempt, RETRY_MS);
    };
    attempt();
    // Tornando nell'app o cambiando lo schermo intero si ricontrolla: costa niente e non cambia niente se è già a posto.
    const recheck = () => {
      if (document.visibilityState !== "visible") return;
      setHaBarHidden(hide);
      setHaSidebarHidden(hide);
    };
    // Di tanto in tanto la barra tornava da sola: la regola va rimessa anche senza che nessuno cambi app.
    const keep = window.setInterval(() => {
      if (document.visibilityState === "visible") setHaBarHidden(hide);
    }, KEEP_MS);
    document.addEventListener("visibilitychange", recheck);
    document.addEventListener("fullscreenchange", recheck);
    window.addEventListener("focus", recheck);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(keep);
      document.removeEventListener("visibilitychange", recheck);
      document.removeEventListener("fullscreenchange", recheck);
      window.removeEventListener("focus", recheck);
    };
  }, [hide]);

  // Per capire cosa vede il tablet a schermo intero: solo misure, nel registro dell'add-on (vedi lib/screen-diag.ts).
  useEffect(() => {
    if (!insideFrame()) return;
    let fsTimer = 0;
    const startTimer = window.setTimeout(() => reportScreenDiag("start"), DIAG_START_MS);
    const onFullscreen = () => {
      window.clearTimeout(fsTimer);
      fsTimer = window.setTimeout(
        () => reportScreenDiag(document.fullscreenElement ? "fullscreen-on" : "fullscreen-off"),
        DIAG_FULLSCREEN_MS
      );
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("webkitfullscreenchange", onFullscreen);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(fsTimer);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("webkitfullscreenchange", onFullscreen);
    };
  }, []);

  return null;
}
