"use client";

import {
  Activity,
  AirVent,
  Baby,
  Bath,
  BedDouble,
  Bot,
  Box,
  Briefcase,
  Building2,
  Car,
  Circle,
  CircleArrowDown,
  CircleArrowUp,
  CircleDot,
  CircleGauge,
  DoorOpen,
  Drill,
  Droplets,
  Eye,
  EyeOff,
  Footprints,
  Fuel,
  Gamepad2,
  Gauge,
  Home,
  Lamp,
  Leaf,
  Library,
  Lightbulb,
  PlugZap,
  Popcorn,
  RobotVacuum,
  Rocket,
  Shirt,
  Sofa,
  SolarPanel,
  Sparkles,
  Star,
  Sun,
  Tent,
  Thermometer,
  TreePine,
  Trees,
  Trash2,
  Type,
  UtensilsCrossed,
  Wind,
  Zap,
  ZapOff,
} from "lucide-react";

import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/base-path";

export type CardIconComponent = React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/** Eén gedeelde iconenset voor kaarten (vacuum, sensor, etc.) zodat overal dezelfde keuze is. */
const BASE_ICONS: Record<string, CardIconComponent> = {
  Activity,
  AirVent,
  Baby,
  Bath,
  BedDouble,
  Bot,
  Box,
  Briefcase,
  Building2,
  Car,
  Circle,
  CircleArrowDown,
  CircleArrowUp,
  CircleDot,
  DoorOpen,
  Drill,
  Droplets,
  Eye,
  EyeOff,
  Footprints,
  Fuel,
  Gamepad2,
  Gauge,
  GaugeCircle: CircleGauge,
  Home,
  Lamp,
  Leaf,
  Library,
  Lightbulb,
  PlugZap,
  Popcorn,
  RobotVacuum,
  Rocket,
  Shirt,
  Sofa,
  SolarPanel,
  Sparkles,
  Star,
  Sun,
  Tent,
  Thermometer,
  TreePine,
  Trees,
  Trash2,
  Type,
  UtensilsCrossed,
  Wind,
  Zap,
  ZapOff,
};

/** Stat pill card: curated Lucide set (kebab-case keys for WidgetConfig.icon). */
export const STAT_PILL_ICON_OPTIONS = [
  "plug-zap",
  "zap",
  "sun",
  "solar-panel",
  "circle-arrow-up",
  "circle-arrow-down",
  "lightbulb",
  "zap-off",
  "air-vent",
  "music",
  "image",
  "speaker",
  "images",
] as const;

export type StatPillIconKey = (typeof STAT_PILL_ICON_OPTIONS)[number];

const STAT_PILL_ICON_SET = new Set<string>(STAT_PILL_ICON_OPTIONS);

/** Normalize stored icon (PascalCase or kebab) to a STAT_PILL_ICON_OPTIONS key. */
export function normalizeStatPillIconKey(icon?: string | null): StatPillIconKey {
  if (!icon) return "sun";
  if (STAT_PILL_ICON_SET.has(icon)) return icon as StatPillIconKey;
  const kebab = icon
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/_/g, "-")
    .toLowerCase();
  if (STAT_PILL_ICON_SET.has(kebab)) return kebab as StatPillIconKey;
  return "sun";
}

/** Kebab-case aliases voor kamers (towel-rack, tent-tree, eye-closed, shelving-unit, tool-case) */
BASE_ICONS.trees = Trees;
BASE_ICONS.popcorn = Popcorn;
BASE_ICONS["utensils-crossed"] = UtensilsCrossed;
BASE_ICONS["towel-rack"] = Bath;
BASE_ICONS.baby = Baby;
BASE_ICONS.rocket = Rocket;
BASE_ICONS.gamepad = Gamepad2;
BASE_ICONS["tent-tree"] = Tent;
BASE_ICONS.footprints = Footprints;
BASE_ICONS["eye-closed"] = EyeOff;
BASE_ICONS.drill = Drill;
BASE_ICONS["shelving-unit"] = Library;
BASE_ICONS["tool-case"] = Briefcase;
BASE_ICONS["robot-vacuum"] = RobotVacuum;

/** Kebab-case aliases for stat pill (and lightbulb shared with light card). */
BASE_ICONS["plug-zap"] = PlugZap;
BASE_ICONS.zap = Zap;
BASE_ICONS.sun = Sun;
BASE_ICONS["solar-panel"] = SolarPanel;
BASE_ICONS["circle-arrow-up"] = CircleArrowUp;
BASE_ICONS["circle-arrow-down"] = CircleArrowDown;
BASE_ICONS.lightbulb = Lightbulb;
BASE_ICONS["zap-off"] = ZapOff;
BASE_ICONS["air-vent"] = AirVent;

export const CARD_ICON_OPTIONS = Object.keys(BASE_ICONS).sort();

/* ------------------------------------------------------------------ */
/* Tutte le icone Lucide (caricate al bisogno) + icone-immagine "img:" */
/* ------------------------------------------------------------------ */

const IMG_PREFIX = "img:";
let lucideAll: Record<string, CardIconComponent> | null = null;
let lucideLoading: Promise<void> | null = null;
const lucideListeners = new Set<() => void>();

/** True se l'icona salvata è un'immagine caricata dall'utente (PNG, GIF, WebP, SVG). */
export function isImageIconName(name?: string | null): boolean {
  return typeof name === "string" && name.startsWith(IMG_PREFIX) && name.length > IMG_PREFIX.length;
}

/** Carica TUTTE le icone Lucide (circa 1400). Chiamata solo quando serve (selettore icone o icona non di base). */
export function loadAllLucideIcons(): Promise<void> {
  if (lucideAll) return Promise.resolve();
  if (!lucideLoading) {
    lucideLoading = import("lucide-react").then((mod) => {
      const out: Record<string, CardIconComponent> = {};
      for (const [key, value] of Object.entries(mod as unknown as Record<string, unknown>)) {
        if (!/^[A-Z]/.test(key)) continue;
        if (key === "Icon" || key.startsWith("Lucide") || key.endsWith("Icon")) continue;
        const v = value as { $$typeof?: symbol } | ((...a: unknown[]) => unknown);
        if (typeof v === "function" || (v && typeof v === "object" && "$$typeof" in v)) {
          out[key] = value as CardIconComponent;
        }
      }
      lucideAll = out;
      lucideListeners.forEach((fn) => fn());
    });
  }
  return lucideLoading;
}

/** Nomi (PascalCase) di tutte le icone Lucide, vuoto finché non sono caricate. */
export function allLucideIconNames(): string[] {
  return lucideAll ? Object.keys(lucideAll).sort() : [];
}

function toPascal(name: string): string {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
}

function resolveLucide(name: string): CardIconComponent | undefined {
  if (!lucideAll) return undefined;
  return lucideAll[name] ?? lucideAll[toPascal(name)];
}

const imageIconCache = new Map<string, CardIconComponent>();
function imageIcon(name: string): CardIconComponent {
  let c = imageIconCache.get(name);
  if (!c) {
    const url = withBasePath(name.slice(IMG_PREFIX.length));
    const ImageIcon: CardIconComponent = ({ className }) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" draggable={false} className={className} style={{ objectFit: "contain" }} />
    );
    c = ImageIcon;
    imageIconCache.set(name, c);
  }
  return c;
}

const lazyIconCache = new Map<string, CardIconComponent>();
function lazyIcon(name: string): CardIconComponent {
  let c = lazyIconCache.get(name);
  if (!c) {
    const LazyIcon: CardIconComponent = ({ className, ...rest }) => {
      const [, setN] = useState(0);
      useEffect(() => {
        if (lucideAll) return;
        const fn = () => setN((n) => n + 1);
        lucideListeners.add(fn);
        void loadAllLucideIcons();
        return () => {
          lucideListeners.delete(fn);
        };
      }, []);
      const Real = resolveLucide(name);
      return Real ? <Real className={className} {...rest} /> : null;
    };
    c = LazyIcon;
    lazyIconCache.set(name, c);
  }
  return c;
}

const PLAUSIBLE_ICON_NAME = /^[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*$/;

/**
 * Tutte le icone: quelle di base (subito), qualsiasi icona Lucide per nome (PascalCase o kebab-case,
 * caricata al bisogno) e le immagini personali "img:<url>".
 */
export const CARD_ICONS: Record<string, CardIconComponent> = new Proxy(BASE_ICONS, {
  get(target, key) {
    if (typeof key !== "string") return Reflect.get(target, key);
    if (key in target) return target[key];
    if (isImageIconName(key)) return imageIcon(key);
    const resolved = resolveLucide(key);
    if (resolved) return resolved;
    if (!lucideAll && PLAUSIBLE_ICON_NAME.test(key)) return lazyIcon(key);
    return undefined;
  },
  has(target, key) {
    if (typeof key !== "string") return Reflect.has(target, key);
    if (key in target || isImageIconName(key)) return true;
    if (lucideAll) return Boolean(resolveLucide(key));
    return PLAUSIBLE_ICON_NAME.test(key);
  },
});
