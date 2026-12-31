"use client";

import { useEffect, useRef } from "react";
import { playVoiceChime } from "@/lib/voice-chime";
import {
  findKodi,
  kodiDeviceKind,
  kodiDeviceUid,
  loadKodiProgram,
  type KodiEvent,
  type KodiSatellite,
  type SatelliteConfig,
  type SatellitePhase,
  type SatelliteUpdate,
} from "@/lib/kodi";
import { findHass, guessThisDevice, loadPipeline, loadWakeWordName, microphoneAvailable, openedInsideHa } from "@/lib/voice-ha";
import { publishVoiceLevel } from "@/lib/voice-level";
import { usesNativeAssist } from "@/lib/native-assist";
import { KODI_WAKE_WORD_ID, type WakeWordStatus } from "@/lib/wake-word";
import { useVoiceSatelliteStore, usesKodi, type VoicePhase, type VoiceSatelliteStore } from "@/stores/voice-satellite-store";

const RETRY_MS = 5_000;
/** KODI c'era e adesso non risponde: Home Assistant si sta riavviando. Lo si aspetta per 5 minuti. */
const PATIENCE = 60;
const KNOWN_KEY = "dashboard.kodi.known";
const store = useVoiceSatelliteStore;

function wasHere(): boolean {
  try {
    return localStorage.getItem(KNOWN_KEY) === "1";
  } catch {
    return false;
  }
}

function remember(): void {
  try {
    localStorage.setItem(KNOWN_KEY, "1");
  } catch {
    // ignore
  }
}

/** Il satellite acceso adesso: gli arrivano gli eventi di KODI. */
let current: KodiSatellite | null = null;

function report(data: Record<string, unknown>): void {
  const hass = findHass();
  const uid = store.getState().kodiDevice?.uid;
  if (hass && uid) void hass.callWS({ type: "kodi_voice/satellite/riferisce", uid, ...data }).catch(() => {});
}

function onKodiEvent(event: KodiEvent): void {
  switch (event.evento) {
    case "config":
      store.setState({ kodiDevice: event.satellite, kodiElsewhere: false });
      if (event.satellite && event.attiva) {
        // Accettato adesso in Home Assistant: si accende da solo.
        const s = store.getState();
        s.setWakeWordId(KODI_WAKE_WORD_ID);
        if (!s.enabled) s.setEnabled(true);
        if (!s.wakeWordEnabled) s.setWakeWordEnabled(true);
      }
      if (event.tolto) store.getState().setEnabled(false);
      break;
    case "ritirati":
      current?.retire();
      break;
    case "sostituito":
      store.setState({ kodiElsewhere: true });
      break;
    case "annuncio": {
      const done = () => report({ finito: event.id });
      if (!current) {
        done();
        break;
      }
      void current
        .announce({ text: event.testo, url: event.url, chime: event.avviso, conversationId: event.conversazione })
        .then(done, done);
      break;
    }
    case "timer":
      if (event.tipo === "finished") void current?.timerFinished(event.nome);
      break;
  }
}

/**
 * Guarda se in questa casa c'è KODI e, se c'è, gli presenta questo dispositivo. Non disegna niente.
 * Resta collegato finché la dashboard è aperta: così in Home Assistant si vede quali satelliti sono accesi.
 */
export function KodiLink() {
  const kodi = useVoiceSatelliteStore((s) => s.kodi);
  const pipelineId = useVoiceSatelliteStore((s) => s.kodiInfo?.pipeline ?? "");

  useEffect(() => {
    if (!openedInsideHa()) {
      store.setState({ kodi: "absent" });
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let leave: (() => unknown) | null = null;
    let listening: ReturnType<typeof findHass> = null;
    let misses = 0;
    // Il collegamento con Home Assistant è tornato: KODI va ripresentato.
    const onReady = () => again(1_000);

    async function connect(): Promise<void> {
      const hass = findHass();
      const uid = kodiDeviceUid();
      if (!hass || !uid) throw new Error("nohass");
      if (!listening) {
        listening = hass;
        hass.connection.addEventListener("ready", onReady);
      }
      const info = await findKodi(hass);
      if (stopped) return;
      if (!info) {
        misses += 1;
        const starting = hass.config?.state != null && hass.config.state !== "RUNNING";
        if (misses < PATIENCE && (starting || wasHere())) throw new Error("nokodi");
        store.setState({ kodi: "absent", kodiInfo: null, kodiDevice: null });
        return;
      }
      misses = 0;
      const s = store.getState();
      const kind = kodiDeviceKind();
      const app = guessThisDevice(hass, navigator.userAgent);
      const close = await hass.connection.subscribeMessage(
        (event) => {
          if (stopped) return;
          const e = event as KodiEvent;
          if (e.evento === "riavvio") {
            again(RETRY_MS);
            return;
          }
          onKodiEvent(e);
        },
        {
          type: "kodi_voice/satellite/collega",
          uid,
          tipo: kind,
          ...(app ? { app: app.id } : {}),
          microfono: microphoneAvailable(),
          // Era già acceso con la versione 3.10: resta un satellite, con la sua voce e la sua cassa.
          attivo: s.enabled && s.wakeWordId === KODI_WAKE_WORD_ID && !usesNativeAssist(),
          cassa: s.speaker,
          voce: s.voice,
        },
        { resubscribe: false }
      );
      if (stopped) {
        void Promise.resolve(close()).catch(() => {});
        return;
      }
      leave = close;
      store.setState({ kodi: "present", kodiInfo: info });
      remember();
    }

    function drop(): void {
      const close = leave;
      leave = null;
      // Se il collegamento è già caduto non c'è niente da chiudere.
      if (close) void Promise.resolve().then(close).catch(() => {});
    }
    function again(delay: number): void {
      if (stopped) return;
      clearTimeout(timer);
      drop();
      timer = setTimeout(attempt, delay);
    }
    function attempt(): void {
      connect().catch(() => again(RETRY_MS));
    }
    attempt();
    return () => {
      stopped = true;
      clearTimeout(timer);
      listening?.connection.removeEventListener("ready", onReady);
      drop();
    };
  }, []);

  // Il nome della parola («Ehi Kodi») lo dice Home Assistant.
  useEffect(() => {
    if (kodi !== "present") return;
    let stopped = false;
    const hass = findHass();
    if (!hass) return;
    loadPipeline(hass, pipelineId)
      .then((p) => (p ? loadWakeWordName(hass, p) : null))
      .then((name) => {
        if (!stopped) store.getState().setHaWakeWordName(name);
      })
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [kodi, pipelineId]);

  return null;
}

const PHASE: Record<SatellitePhase, VoicePhase> = {
  off: "idle",
  starting: "idle",
  armed: "idle",
  done: "idle",
  offline: "idle",
  listening: "listening",
  processing: "processing",
  responding: "responding",
  error: "error",
};

function wakeStatus(update: SatelliteUpdate): WakeWordStatus {
  if (update.phase === "off") return "off";
  if (update.phase === "starting" || update.phase === "offline") return "loading";
  if (update.phase === "error" && update.problem) return update.problem === "denied" ? "denied" : "error";
  return "armed";
}

/** Fasi in cui il microfono aspetta «Ehi Kodi» (o sta già parlando con qualcuno). */
const HEARS = new Set<SatellitePhase>(["armed", "listening", "processing", "responding", "done"]);
let told = { stato: "", ascolta: false };

function applyUpdate(update: SatelliteUpdate): void {
  const { phase } = update;
  store.setState((state) => ({
    satellitePhase: phase,
    satelliteProblem: phase === "error" ? (update.problem ?? null) : null,
    // Un problema del microfono non è una risposta sbagliata: si vede nelle impostazioni e in alto, non a tutto schermo.
    phase: phase === "error" && update.problem ? "idle" : PHASE[phase],
    wakeWordStatus: state.wakeWordEnabled ? wakeStatus(update) : "off",
    wakeWordError: update.problem ?? null,
    followListening: phase === "listening" ? Boolean(update.followUp) : false,
    transcript: update.transcript ?? state.transcript,
    speech: update.speech ?? state.speech,
    error: phase === "error" ? (update.error ?? null) : null,
  }));
  const active = PHASE[phase];
  const stato = active === "error" ? "idle" : active;
  const ascolta = HEARS.has(phase) && store.getState().wakeWordEnabled;
  if (stato === told.stato && ascolta === told.ascolta) return;
  told = { stato, ascolta };
  report({ stato, ascolta });
}

/** Un solo lettore, riusato: su iPhone e iPad quello «sbloccato» dal primo tocco resta sbloccato. */
let player: HTMLAudioElement | null = null;

function play(url: string): { finished: Promise<boolean>; stop: () => void } {
  const audio = player ?? new Audio();
  player = audio;
  let settle: (heard: boolean) => void = () => {};
  const finished = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  audio.onended = () => settle(true);
  audio.onerror = () => settle(false);
  audio.src = url;
  audio.play().catch(() => settle(false));
  return {
    finished,
    stop: () => {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      settle(true);
    },
  };
}

export function satelliteConfig(
  s: Pick<
    VoiceSatelliteStore,
    "kodiInfo" | "kodiDevice" | "wakeWordEnabled" | "silentCommands" | "followUp" | "chime" | "duck" | "gain"
  >
): SatelliteConfig {
  const [ttsEngine = "", ttsLanguage = "", ttsVoice = ""] = (s.kodiDevice?.voce ?? "").split("|");
  return {
    pipelineId: s.kodiInfo?.pipeline ?? "",
    deviceId: s.kodiDevice?.device_id ?? "",
    wakeWord: s.wakeWordEnabled,
    ttsEngine,
    ttsLanguage,
    ttsVoice,
    speaker: s.kodiDevice?.cassa ?? "",
    silentCommands: s.silentCommands,
    followUp: s.followUp,
    chime: s.chime,
    duck: s.duck,
    gain: s.gain,
  };
}

/** Il satellite KODI di questo dispositivo: si accende quando KODI lo ha accettato. Non disegna niente. */
export function KodiVoice() {
  const satellite = useRef<KodiSatellite | null>(null);
  const seen = useRef({ listen: 0, stop: 0, cancel: 0, text: 0 });
  const listenId = useVoiceSatelliteStore((s) => s.listenId);
  const stopListenId = useVoiceSatelliteStore((s) => s.stopListenId);
  const cancelListenId = useVoiceSatelliteStore((s) => s.cancelListenId);
  const textId = useVoiceSatelliteStore((s) => s.textId);
  const ready = useVoiceSatelliteStore((s) => usesKodi(s) && s.kodiDevice != null && !s.kodiElsewhere);
  const version = useVoiceSatelliteStore((s) => s.kodiInfo?.versione ?? "");

  useEffect(() => {
    if (!ready || !version) return;
    let stopped = false;
    let sat: KodiSatellite | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const state = store.getState();
    // I comandi dati prima di accendersi non valgono.
    seen.current = { listen: state.listenId, stop: state.stopListenId, cancel: state.cancelListenId, text: state.textId };
    told = { stato: "", ascolta: false };

    async function switchOn(): Promise<void> {
      let info = store.getState().kodiInfo;
      const hass = findHass();
      if (!info || !hass) throw new Error("nohass");
      let program;
      try {
        program = await loadKodiProgram(info);
      } catch {
        // L'indirizzo firmato dura un'ora: se è scaduto se ne chiede un altro.
        info = await findKodi(hass);
        if (!info) throw new Error("nokodi");
        store.setState({ kodiInfo: info });
        program = await loadKodiProgram(info);
      }
      if (stopped) return;
      sat = program.createSatellite(satelliteConfig(store.getState()), {
        hass: () => findHass(),
        play,
        chime: playVoiceChime,
        update: applyUpdate,
        level: publishVoiceLevel,
        wake: (strength, standout) => report({ sveglia: Math.round(strength * 10) / 10, stacco: Math.round(standout * 10) / 10 }),
        checked: (called) => report({ chiamata: called }),
      });
      satellite.current = sat;
      current = sat;
      void sat.start();
    }
    const attempt = () => {
      switchOn().catch(() => {
        if (!stopped) timer = setTimeout(attempt, RETRY_MS);
      });
    };
    attempt();

    const unsubscribe = store.subscribe((next, before) => {
      const a = satelliteConfig(next);
      const b = satelliteConfig(before);
      if ((Object.keys(a) as (keyof SatelliteConfig)[]).some((k) => a[k] !== b[k])) sat?.configure(a);
    });
    const nudge = () => {
      if (document.visibilityState !== "hidden") sat?.nudge();
    };
    const leaving = () => sat?.leaving();
    window.addEventListener("pagehide", leaving);
    document.addEventListener("visibilitychange", nudge);
    window.addEventListener("pointerdown", nudge);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("pagehide", leaving);
      document.removeEventListener("visibilitychange", nudge);
      window.removeEventListener("pointerdown", nudge);
      unsubscribe();
      sat?.stop();
      if (current === sat) current = null;
      satellite.current = null;
    };
  }, [ready, version]);

  useEffect(() => {
    if (listenId === seen.current.listen) return;
    seen.current.listen = listenId;
    satellite.current?.listenNow();
  }, [listenId]);

  useEffect(() => {
    if (stopListenId === seen.current.stop) return;
    seen.current.stop = stopListenId;
    satellite.current?.finishListening();
  }, [stopListenId]);

  useEffect(() => {
    if (cancelListenId === seen.current.cancel) return;
    seen.current.cancel = cancelListenId;
    satellite.current?.cancel();
  }, [cancelListenId]);

  useEffect(() => {
    if (textId === seen.current.text) return;
    seen.current.text = textId;
    void satellite.current?.sendText(store.getState().pendingText);
  }, [textId]);

  return null;
}
