/**
 * Stato di una tapparella (cover.*) letto dall'entità di Home Assistant.
 * Stessa regola della card «Tapparella»: serve al popup di controllo e al pulsante
 * nella tessera stanza.
 */

export type CoverEntityLike =
  | {
      state?: string | null;
      attributes?: Record<string, unknown> | null;
    }
  | null
  | undefined;

export type CoverView = {
  /** Non raggiungibile o sconosciuta. */
  unavailable: boolean;
  /** Sta salendo o scendendo. */
  moving: boolean;
  /** Aperta, anche solo in parte, oppure in apertura. */
  isOpen: boolean;
  /** 0 = chiusa, 100 = aperta. Senza posizione: chiusa = 0, qualunque altro stato = 100. */
  position: number;
};

// Bitmask di Home Assistant (CoverEntityFeature).
export const COVER_FEATURE_OPEN = 1;
export const COVER_FEATURE_CLOSE = 2;
export const COVER_FEATURE_SET_POSITION = 4;
export const COVER_FEATURE_STOP = 8;

export type CoverCapabilities = {
  canOpen: boolean;
  canClose: boolean;
  canStop: boolean;
  canSetPosition: boolean;
  /** Ha una posizione da mostrare (attributo o comando di posizione). */
  supportsPosition: boolean;
};

export type CoverStatus = {
  key:
    | "cover.state.unavailable"
    | "cover.state.opening"
    | "cover.state.closing"
    | "cover.openPercent"
    | "cover.state.open"
    | "cover.state.closed";
  /** Solo con «cover.openPercent»: la percentuale di apertura. */
  percent?: number;
};

export function coverView(entity: CoverEntityLike): CoverView {
  const state = typeof entity?.state === "string" ? entity.state : "unknown";
  const rawPosition = entity?.attributes?.current_position;
  const position = typeof rawPosition === "number" ? rawPosition : state === "closed" ? 0 : 100;
  const unavailable = state === "unavailable" || state === "unknown";
  const moving = state === "opening" || state === "closing";
  const isOpen =
    !unavailable &&
    (state === "open" ||
      state === "opening" ||
      (state === "closing" && position > 0) ||
      (state !== "closed" && position > 0));
  return { unavailable, moving, isOpen, position };
}

/** Cosa sa fare la tapparella. Senza «supported_features» si ammette tutto. */
export function coverCapabilities(entity: CoverEntityLike): CoverCapabilities {
  const raw = entity?.attributes?.supported_features;
  const features = typeof raw === "number" ? raw : null;
  const has = (flag: number) => features == null || (features & flag) !== 0;
  return {
    canOpen: has(COVER_FEATURE_OPEN),
    canClose: has(COVER_FEATURE_CLOSE),
    canStop: has(COVER_FEATURE_STOP),
    canSetPosition: has(COVER_FEATURE_SET_POSITION),
    supportsPosition:
      typeof entity?.attributes?.current_position === "number" ||
      (features != null && (features & COVER_FEATURE_SET_POSITION) !== 0),
  };
}

/** Il testo di stato da mostrare (come chiave di traduzione), con la stessa regola della card. */
export function coverStatus(entity: CoverEntityLike): CoverStatus {
  const view = coverView(entity);
  const { supportsPosition } = coverCapabilities(entity);
  const state = typeof entity?.state === "string" ? entity.state : "unknown";
  if (view.unavailable) return { key: "cover.state.unavailable" };
  if (state === "opening") return { key: "cover.state.opening" };
  if (state === "closing") return { key: "cover.state.closing" };
  if (supportsPosition && view.position > 0 && view.position < 100) {
    return { key: "cover.openPercent", percent: Math.round(view.position) };
  }
  if (view.isOpen) return { key: "cover.state.open" };
  return { key: "cover.state.closed" };
}
