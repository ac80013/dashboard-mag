/**
 * Stato della «tela» (stage) letto dalle card: misura di riferimento e scala corrente.
 *
 * Le card si trascinano e si limitano ai bordi usando la misura dello schermo. Con la tela attiva lo schermo
 * "vero" è la tela di riferimento (uguale su ogni dispositivo) e la pagina viene solo ingrandita o rimpicciolita:
 * quindi le card chiedono la misura qui invece di window.innerWidth/innerHeight, e dividono per la scala le
 * distanze del dito (che sono in pixel dello schermo vero).
 *
 * Il valore lo scrive ScreenStage durante il render, prima che le card lo leggano.
 */

export type StageRuntime = {
  active: boolean;
  /** Larghezza/altezza della tela di riferimento, in pixel della tela. */
  width: number;
  height: number;
  /** Quanto la tela è ingrandita sullo schermo (1 = nessun ingrandimento). */
  scale: number;
  /** Angolo in alto a sinistra della tela sullo schermo, in pixel dello schermo. */
  left: number;
  top: number;
};

const INACTIVE: StageRuntime = { active: false, width: 0, height: 0, scale: 1, left: 0, top: 0 };

let runtime: StageRuntime = INACTIVE;

export function setStageRuntime(next: StageRuntime | null): void {
  runtime = next ?? INACTIVE;
}

export function getStageRuntime(): StageRuntime {
  return runtime;
}

/** Larghezza disponibile per le card: la tela se è attiva, altrimenti la finestra. */
export function vw(): number {
  if (runtime.active) return runtime.width;
  return typeof window === "undefined" ? 1280 : window.innerWidth;
}

/** Altezza disponibile per le card: la tela se è attiva, altrimenti la finestra. */
export function vh(): number {
  if (runtime.active) return runtime.height;
  return typeof window === "undefined" ? 800 : window.innerHeight;
}

/** Pixel dello schermo → pixel della tela (per le distanze del dito e le misure con getBoundingClientRect). */
export function px(screenPixels: number): number {
  return runtime.active ? screenPixels / runtime.scale : screenPixels;
}

/** Ascissa dello schermo → ascissa della tela. */
export function toStageX(screenX: number): number {
  return runtime.active ? (screenX - runtime.left) / runtime.scale : screenX;
}

/** Ordinata dello schermo (dall'alto) → ordinata della tela (dall'alto). */
export function toStageY(screenY: number): number {
  return runtime.active ? (screenY - runtime.top) / runtime.scale : screenY;
}

/** Punto dello schermo (clientX/clientY) → punto della tela. */
export function toStagePoint(point: { x: number; y: number }): { x: number; y: number } {
  if (!runtime.active) return point;
  return { x: (point.x - runtime.left) / runtime.scale, y: (point.y - runtime.top) / runtime.scale };
}

/** Riquadro dello schermo (getBoundingClientRect) → riquadro della tela, con `top` dall'alto. */
export function toStageRect(rect: { left: number; top: number; width: number; height: number }): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  if (!runtime.active) return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  return {
    left: (rect.left - runtime.left) / runtime.scale,
    top: (rect.top - runtime.top) / runtime.scale,
    width: rect.width / runtime.scale,
    height: rect.height / runtime.scale,
  };
}

/** Riquadro della tela → riquadro dello schermo (per i menu e le evidenziazioni disegnate fuori dalla tela). */
export function toScreenRect(rect: { left: number; top: number; width: number; height: number }): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  if (!runtime.active) return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  return {
    left: runtime.left + rect.left * runtime.scale,
    top: runtime.top + rect.top * runtime.scale,
    width: rect.width * runtime.scale,
    height: rect.height * runtime.scale,
  };
}
