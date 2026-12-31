"use client";

import { create } from "zustand";
import type { VoiceSessionSource } from "@/lib/voice-session";
import type { KodiDevice, KodiInfo, SatellitePhase, SatelliteProblem, VoiceFollowUp } from "@/lib/kodi";
import {
  KODI_WAKE_WORD_ID,
  effectiveWakeWord,
  resolveWakeWordChoice,
  type KodiPresence,
  type WakeWordChoice,
  type WakeWordStatus,
} from "@/lib/wake-word";

/**
 * Impostazioni di QUESTO dispositivo: ogni tablet è un satellite a sé.
 * Stanza, voce e cassa con KODI stanno in Home Assistant: `voice` e `speaker` sono quelle della versione 3.10,
 * lette una volta per non doverle scegliere di nuovo.
 */
const KEYS = {
  enabled: "dashboard.voiceSatellite.enabled",
  pipelineId: "dashboard.voiceSatellite.pipelineId",
  wakeWordEnabled: "dashboard.voiceSatellite.wakeWordEnabled",
  wakeWordId: "dashboard.voiceSatellite.wakeWordId",
  voice: "dashboard.voiceSatellite.voice",
  speaker: "dashboard.voiceSatellite.speaker",
  silentCommands: "dashboard.voiceSatellite.silentCommands",
  followUp: "dashboard.voiceSatellite.followUp",
  chime: "dashboard.voiceSatellite.chime",
  duck: "dashboard.voiceSatellite.duck",
  gain: "dashboard.voiceSatellite.gain",
} as const;

type SettingKey = keyof typeof KEYS;

function read(key: SettingKey): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(KEYS[key]);
  } catch {
    return null;
  }
}

function readFlag(key: SettingKey, fallback: boolean): boolean {
  const value = read(key);
  return value == null ? fallback : value === "true";
}

function write(key: SettingKey, value: string | boolean) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS[key], String(value));
    window.dispatchEvent(new Event("voice-satellite-setting-changed"));
  } catch {
    // ignore
  }
}

export type VoicePhase = "idle" | "listening" | "processing" | "responding" | "error";
export type VoiceGain = "low" | "normal" | "high";

export type VoiceSettings = {
  enabled: boolean;
  pipelineId: string;
  wakeWordEnabled: boolean;
  wakeWordId: WakeWordChoice;
  voice: string;
  speaker: string;
  silentCommands: boolean;
  followUp: VoiceFollowUp;
  chime: boolean;
  duck: boolean;
  gain: VoiceGain;
};

function readSettings(): VoiceSettings {
  const followUp = read("followUp");
  const gain = read("gain");
  return {
    enabled: readFlag("enabled", false),
    pipelineId: read("pipelineId") ?? "",
    wakeWordEnabled: readFlag("wakeWordEnabled", false),
    wakeWordId: resolveWakeWordChoice(read("wakeWordId")),
    voice: read("voice") ?? "",
    speaker: read("speaker") ?? "",
    silentCommands: readFlag("silentCommands", true),
    followUp: followUp === "question" || followUp === "never" ? followUp : "always",
    chime: readFlag("chime", true),
    duck: readFlag("duck", true),
    gain: gain === "low" || gain === "high" ? gain : "normal",
  };
}

export type VoiceSatelliteStore = VoiceSettings & {
  /** C'è KODI in questa casa? */
  kodi: KodiPresence;
  kodiInfo: KodiInfo | null;
  /** Questo dispositivo come satellite KODI; null = non lo è. */
  kodiDevice: KodiDevice | null;
  /** Un'altra scheda di questo stesso dispositivo sta già ascoltando. */
  kodiElsewhere: boolean;
  wakeWordStatus: WakeWordStatus;
  wakeWordError: string | null;
  /** Nome della parola di attivazione della pipeline (es. «Ehi Kodi»). */
  haWakeWordName: string | null;
  satellitePhase: SatellitePhase;
  satelliteProblem: SatelliteProblem;
  followListening: boolean;
  source: VoiceSessionSource;
  listenId: number;
  stopListenId: number;
  cancelListenId: number;
  textId: number;
  pendingText: string;
  open: boolean;
  phase: VoicePhase;
  transcript: string;
  speech: string;
  error: string | null;
  conversationId: string | null;
  set: <K extends SettingKey>(key: K, value: VoiceSettings[K]) => void;
  setEnabled: (v: boolean) => void;
  setPipelineId: (id: string) => void;
  setWakeWordEnabled: (v: boolean) => void;
  setWakeWordId: (id: string) => void;
  setWakeWordStatus: (status: WakeWordStatus, error?: string | null) => void;
  setHaWakeWordName: (name: string | null) => void;
  triggerWakeListen: () => void;
  requestListen: () => void;
  requestStopListen: () => void;
  requestCancelListen: () => void;
  requestText: (text: string) => void;
  setOpen: (open: boolean) => void;
  setPhase: (phase: VoicePhase) => void;
  setTurn: (turn: { transcript?: string; speech?: string; error?: string | null; conversationId?: string | null }) => void;
  resetTurn: () => void;
};

export const useVoiceSatelliteStore = create<VoiceSatelliteStore>((set) => ({
  ...readSettings(),
  kodi: "unknown",
  kodiInfo: null,
  kodiDevice: null,
  kodiElsewhere: false,
  wakeWordStatus: "off",
  wakeWordError: null,
  haWakeWordName: null,
  satellitePhase: "off",
  satelliteProblem: null,
  followListening: false,
  source: "manual",
  listenId: 0,
  stopListenId: 0,
  cancelListenId: 0,
  textId: 0,
  pendingText: "",
  open: false,
  phase: "idle",
  transcript: "",
  speech: "",
  error: null,
  conversationId: null,
  set: (key, value) => {
    write(key, value);
    set({ [key]: value } as Partial<VoiceSatelliteStore>);
  },
  setEnabled: (v) => {
    write("enabled", v);
    set((state) => ({ enabled: v, open: v ? state.open : false, phase: v ? state.phase : "idle" }));
  },
  setPipelineId: (id) => {
    write("pipelineId", id);
    set({ pipelineId: id });
  },
  setWakeWordEnabled: (v) => {
    write("wakeWordEnabled", v);
    set({ wakeWordEnabled: v, wakeWordStatus: v ? "loading" : "off", wakeWordError: null });
  },
  setWakeWordId: (id) => {
    const wakeWordId = resolveWakeWordChoice(id);
    write("wakeWordId", wakeWordId);
    set({ wakeWordId });
  },
  setWakeWordStatus: (status, error = null) => set({ wakeWordStatus: status, wakeWordError: error }),
  setHaWakeWordName: (name) => set({ haWakeWordName: name }),
  triggerWakeListen: () => set((state) => ({ source: "wake", listenId: state.listenId + 1 })),
  requestListen: () => set((state) => ({ source: "manual", listenId: state.listenId + 1 })),
  requestStopListen: () => set((state) => ({ stopListenId: state.stopListenId + 1 })),
  requestCancelListen: () => set((state) => ({ cancelListenId: state.cancelListenId + 1, phase: "idle" })),
  requestText: (text) => set((state) => ({ pendingText: text, textId: state.textId + 1 })),
  setOpen: (open) => set({ open }),
  setPhase: (phase) => set({ phase }),
  setTurn: (turn) =>
    set((state) => ({
      transcript: turn.transcript ?? state.transcript,
      speech: turn.speech ?? state.speech,
      error: turn.error !== undefined ? turn.error : state.error,
      conversationId: turn.conversationId !== undefined ? turn.conversationId : state.conversationId,
    })),
  resetTurn: () => set({ phase: "idle", transcript: "", speech: "", error: null }),
}));

export function hydrateVoiceSatelliteStore() {
  useVoiceSatelliteStore.setState(readSettings());
}

/** La parola che vale davvero qui: «Ehi Kodi» solo se c'è KODI, altrimenti una di quelle del browser. */
export function currentWakeWord(state: Pick<VoiceSatelliteStore, "wakeWordId" | "kodi">): WakeWordChoice | null {
  return effectiveWakeWord(state.wakeWordId, state.kodi);
}

/** Qui risponde KODI (e non la voce di base della dashboard)? */
export function usesKodi(state: Pick<VoiceSatelliteStore, "wakeWordId" | "kodi">): boolean {
  return currentWakeWord(state) === KODI_WAKE_WORD_ID;
}
