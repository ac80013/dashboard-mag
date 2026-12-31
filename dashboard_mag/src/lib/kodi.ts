/**
 * Collegamento con KODI, l'assistente vocale di MAG Smart Home.
 *
 * KODI è un'integrazione di Home Assistant a parte: se in questa casa c'è, consegna lei il programma del satellite
 * e il dispositivo diventa uno dei suoi satelliti, con stanza e cassa. Se non c'è, la dashboard usa la voce di base
 * (le parole riconosciute dal browser). Qui ci sono solo il collegamento e i tipi.
 */
import type { HassLike } from "@/lib/voice-ha";

export type KodiInfo = {
  versione: string;
  /** Indirizzo firmato del programma del satellite. */
  programma: string;
  master: boolean;
  /** La pipeline «Kodi», se c'è. */
  pipeline: string | null;
  /** L'utente di questa pagina può cambiare stanza e cassa? */
  admin: boolean;
};

/** Questo dispositivo, come lo conosce KODI. */
export type KodiDevice = {
  uid: string;
  nome: string;
  device_id: string;
  area_id: string;
  stanza: string;
  /** Cassa da cui risponde. Vuoto = il dispositivo stesso. */
  cassa: string;
  /** «motore|lingua|voce», vuoto = la voce della pipeline. */
  voce: string;
};

export type KodiEvent =
  | { evento: "config"; satellite: KodiDevice | null; attiva?: boolean; tolto?: boolean }
  | { evento: "ritirati" }
  | { evento: "sostituito" }
  | { evento: "riavvio" }
  | { evento: "annuncio"; id: number; testo: string; url: string | null; avviso: string | null; conversazione: string | null }
  | { evento: "timer"; tipo: string; id: string; nome: string; secondi: number; restano: number; attivo: boolean };

export type VoiceFollowUp = "always" | "question" | "never";

export type SatellitePhase = "off" | "starting" | "armed" | "listening" | "processing" | "responding" | "done" | "offline" | "error";

export type SatelliteProblem = "insecure" | "denied" | "nomic" | "failed" | "tap" | "pipeline" | "nohass" | null;

export type SatelliteConfig = {
  pipelineId: string;
  deviceId: string;
  wakeWord: boolean;
  ttsEngine: string;
  ttsLanguage: string;
  ttsVoice: string;
  speaker: string;
  silentCommands: boolean;
  followUp: VoiceFollowUp;
  chime: boolean;
  duck: boolean;
  gain: "low" | "normal" | "high";
};

export type SatelliteUpdate = {
  phase: SatellitePhase;
  problem?: SatelliteProblem;
  transcript?: string;
  speech?: string;
  error?: string | null;
  followUp?: boolean;
};

export type SatelliteDeps = {
  hass: () => HassLike | null;
  play: (url: string) => { finished: Promise<boolean>; stop: () => void };
  chime: () => void;
  update: (update: SatelliteUpdate) => void;
  level?: (db: number, sending: boolean) => void;
  wake?: (strength: number, standout: number) => void;
  /** Con la TV accesa controlla la chiamata: hanno detto davvero «Kodi»? (da KODI 2.0.1) */
  checked?: (called: boolean) => void;
};

/** Il satellite, com'è fatto da fuori. */
export type KodiSatellite = {
  start: () => Promise<void>;
  stop: () => void;
  configure: (config: SatelliteConfig) => void;
  listenNow: () => void;
  finishListening: () => void;
  cancel: () => void;
  leaving: () => void;
  nudge: () => void;
  sendText: (text: string) => Promise<void>;
  retire: () => void;
  announce: (message: { text: string; url?: string | null; chime?: string | null; conversationId?: string | null }) => Promise<void>;
  timerFinished: (name: string) => Promise<void>;
};

export type KodiProgram = {
  version: string;
  createSatellite: (config: SatelliteConfig, deps: SatelliteDeps) => KodiSatellite;
};

/** C'è KODI in questa casa? null = no (o è una versione che non conosce la dashboard). */
export async function findKodi(hass: HassLike): Promise<KodiInfo | null> {
  try {
    const info = (await hass.callWS({ type: "kodi_voice/info" })) as Partial<KodiInfo> | null;
    if (!info || typeof info.programma !== "string" || typeof info.versione !== "string") return null;
    return {
      versione: info.versione,
      programma: info.programma,
      master: info.master === true,
      pipeline: typeof info.pipeline === "string" ? info.pipeline : null,
      admin: info.admin === true,
    };
  } catch (err) {
    // KODI c'è ma si sta avviando: si riprova. Qualunque altra risposta vuol dire che non c'è.
    if ((err as { code?: string } | null)?.code === "not_ready") throw err;
    return null;
  }
}

let program: { version: string; loaded: Promise<KodiProgram> } | null = null;

/** Il programma del satellite, preso dall'integrazione (una volta sola per versione). */
export function loadKodiProgram(info: KodiInfo): Promise<KodiProgram> {
  if (program?.version === info.versione) return program.loaded;
  const url = new URL(info.programma, window.location.origin).href;
  const loaded = (import(/* webpackIgnore: true */ url) as Promise<KodiProgram>).catch((err: unknown) => {
    program = null;
    throw err;
  });
  program = { version: info.versione, loaded };
  return loaded;
}

const UID_KEY = "dashboard.kodi.uid";

/** Il nome fisso di questo dispositivo per KODI: resta lo stesso finché non si cancellano i dati del browser. */
export function kodiDeviceUid(): string {
  try {
    const saved = localStorage.getItem(UID_KEY);
    if (saved && saved.length >= 8) return saved;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const uid = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(UID_KEY, uid);
    return uid;
  } catch {
    return "";
  }
}

export type KodiDeviceKind = "tablet" | "telefono" | "pc";

/** Tablet, telefono o PC? Conta lo schermo del dispositivo, non la finestra. */
export function kodiDeviceKind(nav: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator, size: Pick<Screen, "width" | "height"> = screen): KodiDeviceKind {
  const ua = nav.userAgent;
  const shortSide = Math.min(size.width, size.height);
  const touch = nav.maxTouchPoints > 1;
  if (/iPhone|iPod/i.test(ua)) return "telefono";
  // L'iPad si presenta come un Mac: lo tradisce lo schermo a più dita.
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && touch)) return "tablet";
  if (/Android/i.test(ua)) return shortSide >= 550 ? "tablet" : "telefono";
  return "pc";
}
