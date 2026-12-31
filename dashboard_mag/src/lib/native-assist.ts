/**
 * Assist nativo dell'app Home Assistant (Android / iOS).
 *
 * Il browser concede il microfono solo alle pagine https. L'app di Home Assistant
 * ha però un proprio Assist, con il proprio microfono, che funziona anche in http:
 * quando la pagina non può registrare, il pulsante della dashboard apre quello.
 */
type AssistShowMessage = {
  type: "assist/show";
  payload: { pipeline_id: string; start_listening: boolean };
};

type HaExternal = {
  config?: { hasAssist?: boolean };
  fireMessage?: (message: AssistShowMessage) => void;
};

type HaHostWindow = {
  parent?: unknown;
  document?: { querySelector: (selector: string) => unknown };
};

/** Cerca, dalla pagina verso l'esterno, il collegamento all'app esposto dal frontend di Home Assistant. */
export function findNativeAssist(start: unknown): HaExternal | null {
  let current = start as HaHostWindow | undefined;
  for (let depth = 0; current && depth < 6; depth++) {
    try {
      const root = current.document?.querySelector("home-assistant") as
        | { hass?: { auth?: { external?: HaExternal } } }
        | null
        | undefined;
      const external = root?.hass?.auth?.external;
      if (external?.config?.hasAssist && typeof external.fireMessage === "function") return external;
    } catch {
      // cornice di un altro indirizzo: non leggibile
      return null;
    }
    const next = current.parent as HaHostWindow | undefined;
    if (!next || next === current) return null;
    current = next;
  }
  return null;
}

export function browserMicAvailable(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

/** Vero quando la voce passa dall'app: il browser non può registrare ma l'app sì. */
export function usesNativeAssist(): boolean {
  return typeof window !== "undefined" && !browserMicAvailable() && findNativeAssist(window) !== null;
}

/** Apre Assist nell'app e inizia ad ascoltare. Restituisce false se l'app non c'è. */
export function showNativeAssist(pipelineId: string, start: unknown = window): boolean {
  const external = findNativeAssist(start);
  if (!external?.fireMessage) return false;
  try {
    external.fireMessage({
      type: "assist/show",
      payload: { pipeline_id: pipelineId || "preferred", start_listening: true },
    });
    return true;
  } catch {
    return false;
  }
}
