/** Stile unico per lo sfondo di tutte le card: grigio trasparente (come le card luci) oppure bianco. */
export const CARD_STYLES = ["gray", "white"] as const;

export type CardStyle = (typeof CARD_STYLES)[number];

export const DEFAULT_CARD_STYLE: CardStyle = "gray";

export const CARD_STYLE_ATTR = "data-card-style";

export function isCardStyle(value: unknown): value is CardStyle {
  return typeof value === "string" && (CARD_STYLES as readonly string[]).includes(value);
}

export function getCardStyleOrDefault(value: unknown): CardStyle {
  return isCardStyle(value) ? value : DEFAULT_CARD_STYLE;
}

/** Applica lo stile all'elemento <html>: il CSS fa il resto. */
export function applyCardStyle(style: CardStyle) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute(CARD_STYLE_ATTR, style);
}
