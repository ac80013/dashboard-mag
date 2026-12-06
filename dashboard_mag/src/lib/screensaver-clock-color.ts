import { mixRgb, screensaverClockPairRgb, type Rgb } from "@/lib/theme-accents";

/** "auto" = colore caldo di prima (leggermente influenzato dal colore di risalto). */
export const SCREENSAVER_CLOCK_COLORS = [
  "auto",
  "white",
  "gold",
  "orange",
  "red",
  "pink",
  "purple",
  "blue",
  "cyan",
  "green",
] as const;

export type ScreensaverClockColor = (typeof SCREENSAVER_CLOCK_COLORS)[number];

export const DEFAULT_SCREENSAVER_CLOCK_COLOR: ScreensaverClockColor = "auto";

export function isScreensaverClockColor(value: unknown): value is ScreensaverClockColor {
  return SCREENSAVER_CLOCK_COLORS.some((c) => c === value);
}

export function getScreensaverClockColorOrDefault(value: string | null | undefined): ScreensaverClockColor {
  return isScreensaverClockColor(value) ? value : DEFAULT_SCREENSAVER_CLOCK_COLOR;
}

/** Colore dei minuti per ogni scelta (le ore sono una tinta più chiara). */
const CLOCK_COLOR_RGB: Record<Exclude<ScreensaverClockColor, "auto">, Rgb> = {
  white: [255, 255, 255],
  gold: [244, 186, 88],
  orange: [251, 146, 60],
  red: [248, 113, 113],
  pink: [244, 114, 182],
  purple: [167, 139, 250],
  blue: [96, 165, 250],
  cyan: [34, 211, 238],
  green: [74, 222, 128],
};

const HOUR_LIFT: Rgb = [255, 255, 255];

/** Colori di ore e minuti. Con "auto" resta il comportamento originale. */
export function clockColorPairRgb(color: ScreensaverClockColor, accentId: string | undefined): { hours: Rgb; minutes: Rgb } {
  if (color === "auto") return screensaverClockPairRgb(accentId);
  const minutes = CLOCK_COLOR_RGB[color];
  return { hours: color === "white" ? minutes : mixRgb(minutes, HOUR_LIFT, 0.35), minutes };
}

/** Colore mostrato nel selettore (null per "auto"). */
export function clockColorSwatchRgb(color: ScreensaverClockColor): Rgb | null {
  return color === "auto" ? null : CLOCK_COLOR_RGB[color];
}
