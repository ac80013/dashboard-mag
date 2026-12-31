/**
 * La pagina di Home Assistant che contiene la dashboard (pannello dell'add-on o plancia).
 *
 * La dashboard sta in un riquadro dello stesso sito, quindi può usare il collegamento già aperto da Home Assistant,
 * con l'utente che ha aperto la pagina: niente password né token in più. Fuori da Home Assistant risponde null.
 */

export type HaSocket = { send: (data: Uint8Array) => void; readyState: number; bufferedAmount?: number };

export type HaConnection = {
  socket?: HaSocket | null;
  subscribeMessage: (
    callback: (event: unknown) => void,
    message: Record<string, unknown>,
    options?: { resubscribe?: boolean }
  ) => Promise<() => unknown>;
  addEventListener: (event: string, callback: () => void) => void;
  removeEventListener: (event: string, callback: () => void) => void;
};

export type HaState = { state: string; attributes: Record<string, unknown>; last_changed?: string; last_updated?: string };

export type HassLike = {
  connection: HaConnection;
  connected?: boolean;
  config?: { state?: string };
  callWS: (message: Record<string, unknown>) => Promise<unknown>;
  callApi: (method: string, path: string, data?: Record<string, unknown>) => Promise<unknown>;
  callService: (domain: string, service: string, data?: Record<string, unknown>) => Promise<unknown>;
  hassUrl?: (path?: string) => string;
  states: Record<string, HaState | undefined>;
  entities?: Record<string, { area_id?: string | null; device_id?: string | null; platform?: string; hidden?: boolean } | undefined>;
  devices?: Record<string, HaDevice | undefined>;
  areas?: Record<string, { area_id: string; name: string } | undefined>;
  user?: { is_admin?: boolean } | null;
};

export type HaDevice = {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
  model?: string | null;
  manufacturer?: string | null;
  area_id?: string | null;
  identifiers?: [string, string][];
};

/** Il collegamento di Home Assistant della pagina che contiene questa dashboard, se c'è. */
export function findHass(win: Window | undefined = typeof window === "undefined" ? undefined : window): HassLike | null {
  try {
    const host = (win?.frameElement as Element | null | undefined)?.ownerDocument?.querySelector("home-assistant");
    const hass = (host as unknown as { hass?: HassLike } | null)?.hass;
    return hass && hass.connection && typeof hass.connection.subscribeMessage === "function" ? hass : null;
  } catch {
    return null;
  }
}

/**
 * La dashboard è aperta dentro Home Assistant (pannello dell'add-on o plancia)?
 * Si guarda la pagina che contiene il riquadro, non la barra del titolo: con lo schermo largo e il menu laterale
 * aperto Home Assistant quella barra non la disegna, e il satellite non partiva.
 */
export function openedInsideHa(win: Window | undefined = typeof window === "undefined" ? undefined : window): boolean {
  try {
    return (win?.frameElement as Element | null | undefined)?.ownerDocument?.querySelector("home-assistant") != null;
  } catch {
    return false;
  }
}

/** Il microfono del browser funziona solo su indirizzi https (o localhost). */
export function microphoneAvailable(win: Window | undefined = typeof window === "undefined" ? undefined : window): boolean {
  return Boolean(win?.isSecureContext && win.navigator?.mediaDevices?.getUserMedia);
}

export type HaPipeline = {
  id: string;
  name: string;
  ttsEngine: string | null;
  ttsLanguage: string | null;
  ttsVoice: string | null;
  wakeWordEntity: string | null;
  wakeWordId: string | null;
};

const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);

export function parsePipeline(raw: unknown): HaPipeline | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const id = str(p.id);
  if (!id) return null;
  return {
    id,
    name: str(p.name) ?? id,
    ttsEngine: str(p.tts_engine),
    ttsLanguage: str(p.tts_language) ?? str(p.language),
    ttsVoice: str(p.tts_voice),
    wakeWordEntity: str(p.wake_word_entity),
    wakeWordId: str(p.wake_word_id),
  };
}

/** La pipeline scelta, o quella preferita se `pipelineId` è vuoto. */
export async function loadPipeline(hass: HassLike, pipelineId: string): Promise<HaPipeline | null> {
  const list = (await hass.callWS({ type: "assist_pipeline/pipeline/list" })) as {
    pipelines?: unknown[];
    preferred_pipeline?: unknown;
  };
  const wanted = pipelineId || str(list?.preferred_pipeline);
  const all = (list?.pipelines ?? []).map(parsePipeline).filter((p): p is HaPipeline => p != null);
  return all.find((p) => p.id === wanted) ?? (pipelineId ? null : (all[0] ?? null));
}

/** Il nome della parola di attivazione della pipeline (es. «Ehi Kodi»), come lo dà Home Assistant. */
export async function loadWakeWordName(hass: HassLike, pipeline: HaPipeline): Promise<string | null> {
  if (!pipeline.wakeWordEntity) return null;
  try {
    const info = (await hass.callWS({ type: "wake_word/info", entity_id: pipeline.wakeWordEntity })) as {
      wake_words?: { id?: string; name?: string }[];
    };
    const words = info?.wake_words ?? [];
    const found = pipeline.wakeWordId ? words.find((w) => w.id === pipeline.wakeWordId) : words[0];
    return found?.name?.trim() || prettyWakeWord(pipeline.wakeWordId);
  } catch {
    return prettyWakeWord(pipeline.wakeWordId);
  }
}

function prettyWakeWord(id: string | null): string | null {
  if (!id) return null;
  return id.replace(/_+/g, " ").replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

export function deviceLabel(device: HaDevice): string {
  return device.name_by_user?.trim() || device.name?.trim() || device.model?.trim() || device.id;
}

/** I telefoni e tablet con l'app di Home Assistant. */
export function mobileDevices(hass: HassLike): HaDevice[] {
  return Object.values(hass.devices ?? {})
    .filter((d): d is HaDevice => Boolean(d?.identifiers?.some(([domain]) => domain === "mobile_app")))
    .sort((a, b) => deviceLabel(a).localeCompare(deviceLabel(b), "it"));
}

/**
 * Quale di quei dispositivi è questo tablet: l'app per Android scrive il modello nel suo nome
 * («Home Assistant/2026.12.1 (Android 14; A6)»). Se il modello non c'è o ce n'è più di uno uguale, si sceglie a mano.
 */
export function guessThisDevice(hass: HassLike, userAgent: string): HaDevice | null {
  const inside = userAgent.match(/Home ?Assistant\/[^(]*\(([^)]*)\)/i)?.[1] ?? "";
  const parts = inside.split(";").map((p) => p.trim().toLowerCase());
  if (parts.length === 0) return null;
  const same = mobileDevices(hass).filter((d) => d.model && parts.includes(d.model.trim().toLowerCase()));
  return same.length === 1 ? (same[0] ?? null) : null;
}

export function areaOfEntity(hass: HassLike, entityId: string): string | null {
  const entity = hass.entities?.[entityId];
  if (!entity) return null;
  return entity.area_id ?? (entity.device_id ? (hass.devices?.[entity.device_id]?.area_id ?? null) : null);
}

export type HaSpeaker = { id: string; name: string; area: string | null; areaId: string | null };

const PLATFORM_NAMES: Record<string, string> = {
  music_assistant: "Music Assistant",
  cast: "Google Cast",
  sonos: "Sonos",
  webostv: "TV",
  samsungtv: "TV",
  samsungtv_smart: "TV",
  androidtv_remote: "TV",
  dlna_dmr: "DLNA",
  apple_tv: "Apple TV",
};

/**
 * Le casse che possono leggere una risposta, con quelle della stanza indicata per prime.
 * Gli Echo non ci sono: Alexa non riproduce l'audio delle voci di Home Assistant.
 */
export function listSpeakers(hass: HassLike, roomId: string | null): HaSpeaker[] {
  const found = Object.entries(hass.states)
    .filter(([id, state]) => {
      if (!id.startsWith("media_player.") || !state) return false;
      const entity = hass.entities?.[id];
      if (entity?.hidden || entity?.platform?.startsWith("alexa")) return false;
      return Boolean(Number(state.attributes.supported_features ?? 0) & 512);
    })
    .map(([id, state]) => {
      const areaId = areaOfEntity(hass, id);
      return {
        id,
        areaId,
        area: areaId ? (hass.areas?.[areaId]?.name ?? null) : null,
        name: String(state?.attributes.friendly_name ?? id.slice(13)).trim(),
        platform: hass.entities?.[id]?.platform ?? "",
      };
    });
  const same = new Map<string, number>();
  for (const s of found) same.set(s.name, (same.get(s.name) ?? 0) + 1);
  const rank = (s: { areaId: string | null }) => (roomId && s.areaId === roomId ? 0 : s.areaId ? 1 : 2);
  return found
    .map((s) => ({
      id: s.id,
      areaId: s.areaId,
      area: s.area,
      // Due «Cucina» nell'elenco non si distinguono: si aggiunge da dove arrivano.
      name: (same.get(s.name) ?? 0) > 1 && s.platform ? `${s.name} (${PLATFORM_NAMES[s.platform] ?? s.platform})` : s.name,
    }))
    .sort((a, b) => rank(a) - rank(b) || (a.area ?? "").localeCompare(b.area ?? "", "it") || a.name.localeCompare(b.name, "it"));
}

export type HaVoice = { engine: string; engineName: string; language: string; voice: string | null; name: string };

/** Le voci installate in Home Assistant che parlano la lingua indicata. */
export async function listVoices(hass: HassLike, language: string): Promise<HaVoice[]> {
  const engines = (await hass.callWS({ type: "tts/engine/list", language })) as {
    providers?: { engine_id?: string; name?: string; deprecated?: boolean; supported_languages?: string[] | null }[];
  };
  const out: HaVoice[] = [];
  for (const provider of engines?.providers ?? []) {
    const engine = provider.engine_id;
    const lang = provider.supported_languages?.[0];
    if (!engine || provider.deprecated || !lang) continue;
    const engineName =
      (hass.states[engine]?.attributes.friendly_name as string | undefined)?.trim() || provider.name || engine.replace(/^tts\./, "");
    let voices: { voice_id?: string; name?: string }[] = [];
    try {
      const got = (await hass.callWS({ type: "tts/engine/voices", engine_id: engine, language: lang })) as {
        voices?: { voice_id?: string; name?: string }[] | null;
      };
      voices = got?.voices ?? [];
    } catch {
      voices = [];
    }
    const real = voices.filter((v) => v.voice_id && v.voice_id !== "default");
    if (real.length === 0) out.push({ engine, engineName, language: lang, voice: null, name: engineName });
    for (const v of real) out.push({ engine, engineName, language: lang, voice: v.voice_id ?? null, name: v.name ?? v.voice_id ?? "" });
  }
  return out;
}
