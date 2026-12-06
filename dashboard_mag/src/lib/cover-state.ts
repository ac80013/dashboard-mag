/**
 * Stato di una tapparella (cover.*) letto dall'entità di Home Assistant.
 * Stessa regola della card «Tapparella»: serve al pulsante nella tessera stanza.
 */

export type CoverEntityLike =
  | {
      state?: string | null;
      attributes?: Record<string, unknown> | null;
    }
  | null
  | undefined;

export type CoverView = {
  /** Non raggiungibile o sconosciuta: il pulsante resta spento. */
  unavailable: boolean;
  /** Sta salendo o scendendo. */
  moving: boolean;
  /** Aperta, anche solo in parte, oppure in apertura. */
  isOpen: boolean;
};

export type CoverToggleService = "stop_cover" | "close_cover" | "open_cover";

export function coverView(entity: CoverEntityLike): CoverView {
  const state = typeof entity?.state === "string" ? entity.state : "unknown";
  const rawPosition = entity?.attributes?.current_position;
  // Senza posizione: chiusa = 0, qualunque altro stato = 100.
  const position = typeof rawPosition === "number" ? rawPosition : state === "closed" ? 0 : 100;
  const unavailable = state === "unavailable" || state === "unknown";
  const moving = state === "opening" || state === "closing";
  const isOpen =
    !unavailable &&
    (state === "open" ||
      state === "opening" ||
      (state === "closing" && position > 0) ||
      (state !== "closed" && position > 0));
  return { unavailable, moving, isOpen };
}

/** Servizio da chiamare toccando il pulsante: se si muove la ferma, se è aperta la chiude, altrimenti la apre. */
export function coverToggleService(view: CoverView): CoverToggleService {
  if (view.moving) return "stop_cover";
  return view.isOpen ? "close_cover" : "open_cover";
}
