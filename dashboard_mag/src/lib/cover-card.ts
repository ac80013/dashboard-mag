/** Card Tapparella: forme, dimensioni e azione al tocco. */

export type CoverCardLayout = "horizontal" | "square" | "controls";

/** Cosa fa un tocco sulla card: alterna (accende/spegne, apre/chiude) oppure apre i controlli. */
export type CardTapAction = "toggle" | "more_info";

export const COVER_CARD_MIN_WIDTH = 140;
export const COVER_CARD_MAX_WIDTH = 520;
export const COVER_CARD_MIN_HEIGHT = 72;
export const COVER_CARD_MAX_HEIGHT = 420;

export function coverCardDefaultSize(layout: CoverCardLayout | undefined): { width: number; height: number } {
  if (layout === "square") return { width: 160, height: 160 };
  if (layout === "controls") return { width: 260, height: 160 };
  return { width: 240, height: 80 };
}

/** Sotto questa larghezza le card orizzontali usano margini stretti, così i nomi lunghi non vengono tagliati. */
export const COMPACT_CARD_MAX_WIDTH = 180;

/** Misura dei margini interni di una card flottante (Pulsante, Persona): stretti se la card è stretta. */
export function floatingCardSize(layout: CoverCardLayout | undefined, width: number): "sm" | "md" {
  return layout !== "square" && width < COMPACT_CARD_MAX_WIDTH ? "sm" : "md";
}

export function clampCoverCardWidth(value: number): number {
  return Math.min(COVER_CARD_MAX_WIDTH, Math.max(COVER_CARD_MIN_WIDTH, Math.round(value)));
}

export function clampCoverCardHeight(value: number): number {
  return Math.min(COVER_CARD_MAX_HEIGHT, Math.max(COVER_CARD_MIN_HEIGHT, Math.round(value)));
}

/** Ridimensiona dall'angolo in basso a destra tenendo fermo l'angolo in alto a sinistra. */
export function resizeCoverCardFromBottomRight(input: {
  startWidth: number;
  startHeight: number;
  startLeft: number;
  startBottom: number;
  dx: number;
  dy: number;
  viewportWidth: number;
  viewportHeight: number;
}): { width: number; height: number; left: number; bottom: number } {
  const top = input.viewportHeight - input.startBottom - input.startHeight;
  const maxWidth = Math.max(COVER_CARD_MIN_WIDTH, Math.min(COVER_CARD_MAX_WIDTH, Math.floor(input.viewportWidth - input.startLeft)));
  const maxHeight = Math.max(
    COVER_CARD_MIN_HEIGHT,
    Math.min(COVER_CARD_MAX_HEIGHT, Math.floor(input.viewportHeight - Math.max(0, top)))
  );
  const width = Math.min(maxWidth, clampCoverCardWidth(input.startWidth + input.dx));
  const height = Math.min(maxHeight, clampCoverCardHeight(input.startHeight + input.dy));
  const bottom = Math.max(0, input.viewportHeight - Math.max(0, top) - height);
  return { width, height, left: input.startLeft, bottom };
}
