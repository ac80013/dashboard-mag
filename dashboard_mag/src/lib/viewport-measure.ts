/**
 * Quanto schermo c'è davvero da riempire.
 *
 * Di solito è la finestra (`innerWidth` × `innerHeight`). Fa eccezione lo schermo intero dentro Home Assistant:
 * il riquadro con la dashboard passa sopra tutta la pagina (e il suo riempimento per le barre di Android sparisce),
 * e su un tablet la finestra che l'app Android dà al riquadro può essere più alta dello schermo o finire sotto
 * le barre di stato e di navigazione: in quel caso il fondo della dashboard veniva tagliato.
 */

import type { Viewport } from "@/lib/screen-stage";

export type Insets = { top: number; right: number; bottom: number; left: number };

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Una fascia più grande di questa parte della finestra non è una barra di sistema: si ignora. */
const MAX_INSET_SHARE = 0.25;

export type MeasureInput = {
  innerWidth: number;
  innerHeight: number;
  /** Larghezza della finestra del browser (`outerWidth`): diversa da `innerWidth` solo se la pagina è ingrandita o rimpicciolita. */
  outerWidth?: number;
  /** Misura dello schermo fisico (`screen.width` / `screen.height`), se nota. */
  screenWidth?: number;
  screenHeight?: number;
  /**
   * Una finestra non può essere più grande dello schermo: dove l'app Android può dare al riquadro una finestra
   * troppo alta (tablet e telefoni) la si riporta alla misura dello schermo. Sul computer no: lì lo zoom della
   * pagina cambia le misure e non c'è questo problema.
   */
  clampToScreen?: boolean;
  /** Questa pagina è a schermo intero (è lei, o il riquadro che la contiene). */
  fullscreen: boolean;
  /** Questa pagina sta in un riquadro della stessa origine (Home Assistant). */
  embedded: boolean;
  /** Ingrandimento della pagina diverso da 1: le misure dello schermo non sono confrontabili. */
  zoomed?: boolean;
  /** Fasce che questa pagina già conosce (`env(safe-area-inset-*)`). */
  ownInsets?: Insets;
  /** Fasce che conosce la pagina di Home Assistant che ci contiene. */
  hostInsets?: Insets;
};

function sane(n: number | undefined): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}

function insetsOf(raw: Insets | undefined): Insets {
  return {
    top: sane(raw?.top),
    right: sane(raw?.right),
    bottom: sane(raw?.bottom),
    left: sane(raw?.left),
  };
}

function hasAny(i: Insets): boolean {
  return i.top > 0 || i.right > 0 || i.bottom > 0 || i.left > 0;
}

/** Pagina ingrandita o rimpicciolita dal browser: la finestra e lo schermo non sono più nelle stesse unità. */
function pageZoomed(innerWidth: number, outerWidth: number | undefined): boolean {
  const outer = sane(outerWidth);
  if (outer <= 0 || innerWidth <= 0) return false;
  const ratio = outer / innerWidth;
  // Largo margine: a schermo intero le due misure coincidono, uno zoom del browser (90%, 110%…) le allontana di più.
  return ratio < 0.92 || ratio > 1.08;
}

/** Ripulisce le fasce dalle misure assurde (non possono mangiare mezza finestra). */
function plausible(i: Insets, width: number, height: number): Insets {
  const keep = (value: number, size: number) => (value <= size * MAX_INSET_SHARE ? Math.round(value) : 0);
  return {
    top: keep(i.top, height),
    bottom: keep(i.bottom, height),
    left: keep(i.left, width),
    right: keep(i.right, width),
  };
}

/**
 * La parte di finestra da riempire. Fuori dallo schermo intero in Home Assistant è la finestra com'è,
 * senza nessuna correzione: PC, tablet con la pagina aperta da sola e pannello normale non cambiano.
 */
export function measureViewport(input: MeasureInput): Viewport {
  let width = Math.round(input.innerWidth);
  let height = Math.round(input.innerHeight);
  if (!input.fullscreen || !input.embedded || input.zoomed || pageZoomed(width, input.outerWidth)) {
    return { width, height };
  }

  // Una finestra non può essere più grande dello schermo: se lo è (l'app Android la fa alta come il contenuto
  // della pagina di sotto), il di più sta fuori dallo schermo e quello che ci cade viene tagliato.
  const sw = sane(input.screenWidth);
  const sh = sane(input.screenHeight);
  if (input.clampToScreen && sw > 0 && sh > 0) {
    const long = Math.max(sw, sh);
    const short = Math.min(sw, sh);
    const landscape = width >= height;
    width = Math.min(width, Math.round(landscape ? long : short));
    height = Math.min(height, Math.round(landscape ? short : long));
  }

  // Le barre di Android sopra lo schermo intero: le conosce la pagina di Home Assistant. Se questa pagina già le
  // conosce (env() dentro il riquadro) ci pensa il suo stile e non si tolgono due volte.
  const own = insetsOf(input.ownInsets);
  const host = plausible(insetsOf(input.hostInsets), width, height);
  if (hasAny(own) || !hasAny(host)) return { width, height };
  const result: Viewport = {
    width: width - host.left - host.right,
    height: height - host.top - host.bottom,
  };
  if (host.left > 0) result.insetLeft = host.left;
  if (host.top > 0) result.insetTop = host.top;
  return result;
}

/** Stessa misura (anche nelle fasce)? Serve a non ridisegnare la tela per niente. */
export function sameViewport(a: Viewport | null, b: Viewport | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.width === b.width &&
    a.height === b.height &&
    (a.insetLeft ?? 0) === (b.insetLeft ?? 0) &&
    (a.insetTop ?? 0) === (b.insetTop ?? 0)
  );
}

/** Legge le quattro fasce da una funzione che dà il valore di una variabile CSS (o di una misura). */
export function readInsets(read: (side: "top" | "right" | "bottom" | "left") => string | null | undefined): Insets {
  const num = (side: "top" | "right" | "bottom" | "left") => {
    const value = parseFloat(String(read(side) ?? ""));
    return Number.isFinite(value) && value > 0 ? value : 0;
  };
  return { top: num("top"), right: num("right"), bottom: num("bottom"), left: num("left") };
}
