/**
 * Tela di riferimento della dashboard.
 *
 * Le card sono posizionate in pixel. Per averle identiche su ogni schermo (tablet, monitor, un account con la
 * barra laterale di Home Assistant e uno senza) la dashboard vive in una tela di misura fissa, che si
 * ingrandisce o rimpicciolisce in proporzione per stare nello schermo. Cambia solo la scala, mai la disposizione.
 */

export type StageSize = { w: number; h: number };
export type Viewport = {
  width: number;
  height: number;
  /**
   * Fascia a sinistra / in alto che sta sotto qualcosa che non è della dashboard (le barre di Android sopra lo
   * schermo intero): `width` e `height` sono già la parte libera, qui c'è dove comincia. Manca quando non serve.
   */
  insetLeft?: number;
  insetTop?: number;
};

export type StageGeometry = {
  /** Tela attiva (schermo orizzontale abbastanza grande). Altrimenti la pagina si comporta come prima. */
  active: boolean;
  width: number;
  height: number;
  scale: number;
  /** Angolo in alto a sinistra della tela sullo schermo (centrata in larghezza, in alto), in pixel dello schermo. */
  left: number;
  top: number;
};

export const STAGE_MIN_WIDTH = 640;
export const STAGE_MIN_HEIGHT = 360;
export const STAGE_MAX_WIDTH = 4096;
export const STAGE_MAX_HEIGHT = 2560;
/** Sotto questa larghezza (telefono) o in verticale la dashboard resta come prima. */
export const STAGE_MIN_VIEWPORT_WIDTH = 640;

const INACTIVE: StageGeometry = { active: false, width: 0, height: 0, scale: 1, left: 0, top: 0 };

/** Sotto questa scala (telefono in orizzontale) le pagine che non sono la dashboard restano come prima: così sarebbero illeggibili. */
export const STAGE_MIN_PAGE_SCALE = 0.6;

/** Tela valida, oppure null. */
export function normalizeStage(raw: unknown): StageSize | null {
  if (!raw || typeof raw !== "object") return null;
  const { w, h } = raw as { w?: unknown; h?: unknown };
  if (typeof w !== "number" || typeof h !== "number" || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  const width = Math.round(w);
  const height = Math.round(h);
  if (width < STAGE_MIN_WIDTH || width > STAGE_MAX_WIDTH) return null;
  if (height < STAGE_MIN_HEIGHT || height > STAGE_MAX_HEIGHT) return null;
  // La tela è sempre orizzontale: una misura in verticale viene da uno schermo girato, non è un riferimento.
  if (height >= width) return null;
  return { w: width, h: height };
}

/** La tela si usa solo con lo schermo orizzontale e non piccolo come un telefono. */
export function stageAllowedFor(viewport: Viewport): boolean {
  return viewport.width >= STAGE_MIN_VIEWPORT_WIDTH && viewport.width > viewport.height;
}

/** Misura di partenza della tela: quella dello schermo su cui la disposizione viene creata. */
export function stageFromViewport(viewport: Viewport): StageSize | null {
  return stageAllowedFor(viewport) ? normalizeStage({ w: viewport.width, h: viewport.height }) : null;
}

/** Le card stanno su una griglia di 16 px: la tela cresce a multipli di questo, così quelle già messe restano allineate. */
export const STAGE_GROW_STEP = 16;
/** Sotto questa differenza (pixel della tela) non vale la pena allungare la tela. */
export const STAGE_GROW_MIN = 32;
/** La tela non diventa più «alta» di 4:3 (un tablet in orizzontale): oltre, gli altri schermi si rimpicciolirebbero troppo. */
export const STAGE_MIN_ASPECT = 4 / 3;

/**
 * Tela più alta per riempire uno schermo più alto (tablet 4:3 o 16:10 su una tela 16:9).
 * La larghezza non cambia mai e la tela non si accorcia mai: sullo schermo che la chiede le card restano della
 * stessa misura e lo spazio vuoto in basso diventa tela. Risponde null se non serve (o non si può) crescere.
 * L'altezza è un multiplo del passo della griglia sopra quella di prima, così chi chiama sposta le card
 * di quella differenza e restano dove sono.
 */
export function growStageToViewport(viewport: Viewport, stage: StageSize): StageSize | null {
  if (!stageAllowedFor(viewport)) return null;
  // Altezza che, alla scala data dalla larghezza, riempie lo schermo fino in fondo.
  const wanted = (viewport.height * stage.w) / viewport.width;
  if (!Number.isFinite(wanted)) return null;
  const ceiling = Math.min(STAGE_MAX_HEIGHT, Math.floor(stage.w / STAGE_MIN_ASPECT));
  const target = Math.min(wanted, ceiling);
  const steps = Math.floor((target - stage.h) / STAGE_GROW_STEP);
  if (steps * STAGE_GROW_STEP < STAGE_GROW_MIN) return null;
  return normalizeStage({ w: stage.w, h: stage.h + steps * STAGE_GROW_STEP });
}

/**
 * Adatta la tela allo schermo mantenendo le proporzioni (la tela intera sempre visibile).
 * Centrata in larghezza; in altezza resta attaccata in alto, così la barra in alto arriva al bordo dello schermo
 * e lo spazio che avanza finisce sotto (dove ci sono solo lo sfondo e le card più in basso).
 * Se una parte dello schermo è coperta dalle barre di Android (`insetLeft`/`insetTop`) la tela parte da dopo.
 */
export function fitStage(viewport: Viewport, stage: StageSize | null): StageGeometry {
  if (!stage || !stageAllowedFor(viewport)) return INACTIVE;
  const scale = Math.min(viewport.width / stage.w, viewport.height / stage.h);
  if (!Number.isFinite(scale) || scale <= 0) return INACTIVE;
  return {
    active: true,
    width: stage.w,
    height: stage.h,
    scale,
    left: (viewport.insetLeft ?? 0) + Math.round((viewport.width - stage.w * scale) / 2),
    top: viewport.insetTop ?? 0,
  };
}

/**
 * Geometria per una pagina. La dashboard usa sempre la tela (le card devono stare dove le hai messe);
 * le altre pagine la usano finché la scala non diventa troppo piccola per leggere.
 */
export function pageGeometry(geometry: StageGeometry, isDashboard: boolean): StageGeometry {
  if (isDashboard || !geometry.active || geometry.scale >= STAGE_MIN_PAGE_SCALE) return geometry;
  return INACTIVE;
}
