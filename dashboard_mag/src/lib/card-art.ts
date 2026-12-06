/**
 * Immagini «a tema» per le card: una libreria globale con un'immagine per ogni tipo di card e per ogni stato
 * (luce accesa/spenta, tapparella aperta/chiusa...). Le card le usano da sole, senza impostarle una per una.
 */

export type CardArtKind =
  | "luce"
  | "striscia"
  | "lampadario"
  | "piantana"
  | "lampada"
  | "tapparella"
  | "porta"
  | "garage"
  | "termostato"
  | "ingresso"
  | "uscita"
  | "riposino"
  | "buongiorno"
  | "buonanotte"
  | "pulizie";

export type CardArtDef = {
  kind: CardArtKind;
  label: string;
  group: "luci" | "aperture" | "clima" | "scene";
  /** Stati disponibili, nell'ordine in cui compaiono. */
  states: readonly { id: string; label: string }[];
  /** `cover`: foto a tutta altezza; `contain`: oggetto ritagliato, allineato a destra. */
  fit: "cover" | "contain";
};

const ON_OFF = [
  { id: "on", label: "Acceso" },
  { id: "off", label: "Spento" },
] as const;
const SCENE_STATES = [
  { id: "on", label: "Attiva" },
  { id: "off", label: "Inattiva" },
] as const;

export const CARD_ART_DEFS: readonly CardArtDef[] = [
  { kind: "luce", label: "Luce (generica)", group: "luci", states: ON_OFF, fit: "cover" },
  { kind: "striscia", label: "Striscia LED", group: "luci", states: ON_OFF, fit: "cover" },
  { kind: "lampadario", label: "Lampadario", group: "luci", states: ON_OFF, fit: "cover" },
  { kind: "piantana", label: "Piantana", group: "luci", states: ON_OFF, fit: "cover" },
  { kind: "lampada", label: "Lampada", group: "luci", states: ON_OFF, fit: "cover" },
  { kind: "tapparella", label: "Tapparella", group: "aperture", states: [{ id: "aperta", label: "Aperta" }, { id: "chiusa", label: "Chiusa" }], fit: "cover" },
  { kind: "porta", label: "Porta", group: "aperture", states: [{ id: "aperta", label: "Aperta" }, { id: "chiusa", label: "Chiusa" }], fit: "cover" },
  { kind: "garage", label: "Garage", group: "aperture", states: [{ id: "aperto", label: "Aperto" }, { id: "chiuso", label: "Chiuso" }], fit: "cover" },
  { kind: "termostato", label: "Termostato", group: "clima", states: [{ id: "spento", label: "Spento" }, { id: "caldo", label: "Caldo" }, { id: "freddo", label: "Freddo" }], fit: "cover" },
  { kind: "ingresso", label: "Ingresso", group: "scene", states: SCENE_STATES, fit: "cover" },
  { kind: "uscita", label: "Uscita", group: "scene", states: SCENE_STATES, fit: "cover" },
  { kind: "riposino", label: "Riposino", group: "scene", states: SCENE_STATES, fit: "cover" },
  { kind: "buongiorno", label: "Buongiorno", group: "scene", states: SCENE_STATES, fit: "cover" },
  { kind: "buonanotte", label: "Buonanotte", group: "scene", states: SCENE_STATES, fit: "cover" },
  { kind: "pulizie", label: "Pulizie", group: "scene", states: SCENE_STATES, fit: "cover" },
];

export const CARD_ART_GROUP_LABELS: Record<CardArtDef["group"], string> = {
  luci: "Luci",
  aperture: "Tapparelle, porte e garage",
  clima: "Termostati",
  scene: "Scene e pulsanti",
};

const DEF_BY_KIND = new Map<string, CardArtDef>(CARD_ART_DEFS.map((d) => [d.kind, d]));

export function isCardArtKind(value: unknown): value is CardArtKind {
  return typeof value === "string" && DEF_BY_KIND.has(value);
}

export function cardArtDef(kind: string): CardArtDef | undefined {
  return DEF_BY_KIND.get(kind);
}

export function isCardArtState(kind: string, state: string): boolean {
  return !!DEF_BY_KIND.get(kind)?.states.some((s) => s.id === state);
}

/** Libreria letta dal server: tipo → stato → indirizzo dell'immagine. */
export type CardArtLibrary = Partial<Record<string, Partial<Record<string, string>>>>;

/** Valore di `art_kind` di una card: «none» spegne l'immagine automatica. */
export type CardArtChoice = CardArtKind | "none" | undefined;

type Entityish = { state?: string; attributes?: Record<string, unknown> } | null | undefined;

const KEYWORDS: { kind: CardArtKind; re: RegExp }[] = [
  { kind: "buonanotte", re: /buona\s*notte|good\s*night|nottata|\bnotte\b|\bnight\b|dormi/i },
  { kind: "buongiorno", re: /buon\s*giorno|buongiorno|good\s*morning|sveglia|\bmattin/i },
  { kind: "riposino", re: /riposino|pisolino|pennichella|\bnap\b|relax/i },
  { kind: "pulizie", re: /pulizi|clean|aspirapolvere|robot/i },
  { kind: "ingresso", re: /ingress|entrata|\bentro\b|rientro|torno|arrivo|\bhome\b|benvenut/i },
  { kind: "uscita", re: /uscit|esco|\baway\b|fuori\s*casa|leaving/i },
];

const LIGHT_KEYWORDS: { kind: CardArtKind; re: RegExp }[] = [
  { kind: "striscia", re: /striscia|\bled\b|strip|nastro/i },
  { kind: "lampadario", re: /lampadario|sospension|plafon|soffitto|chandelier|pendant|ceiling/i },
  { kind: "piantana", re: /piantana|floor\s*lamp|terra/i },
  { kind: "lampada", re: /lampada|abat|comodino|scrivania|tavolo|lamp\b/i },
];

function textOf(entityId: string | undefined, title: string | undefined, entity: Entityish): string {
  const friendly = typeof entity?.attributes?.friendly_name === "string" ? (entity.attributes.friendly_name as string) : "";
  return `${title ?? ""} ${friendly} ${entityId ?? ""}`;
}

/** Quale immagine usare per una card: scelta fatta a mano oppure dedotta dal tipo, dal nome e dall'entità. */
export function cardArtKindFor(args: {
  type: string;
  entityId?: string;
  title?: string;
  entity?: Entityish;
  choice?: CardArtChoice | string;
}): CardArtKind | null {
  const { type, entityId, title, entity, choice } = args;
  if (choice === "none") return null;
  if (isCardArtKind(choice)) return choice;
  const text = textOf(entityId, title, entity);
  const domain = entityId?.split(".")[0] ?? "";
  if (type === "light_card") {
    return LIGHT_KEYWORDS.find((k) => k.re.test(text))?.kind ?? "luce";
  }
  if (type === "cover_card") {
    const cls = typeof entity?.attributes?.device_class === "string" ? (entity.attributes.device_class as string) : "";
    if (cls === "garage" || /garage|box\s*auto|basculante|sezionale/i.test(text)) return "garage";
    if (cls === "door" || cls === "gate" || /\bporta\b|portone|cancello|ingresso/i.test(text)) return "porta";
    return "tapparella";
  }
  if (type === "climate_card" || type === "climate_card_2") return "termostato";
  if (type === "button_card") {
    if (domain !== "script" && domain !== "scene" && domain !== "button" && domain !== "input_button" && domain !== "automation") return null;
    return KEYWORDS.find((k) => k.re.test(text))?.kind ?? null;
  }
  return null;
}

/** Stato da mostrare (uno degli stati del tipo) in base all'entità. */
export function cardArtStateFor(kind: CardArtKind, entity: Entityish, active = false): string {
  const state = (entity?.state ?? "").toLowerCase();
  switch (kind) {
    case "tapparella":
    case "porta":
      return state === "closed" || state === "closing" || state === "locked" || state === "off" ? "chiusa" : "aperta";
    case "garage":
      return state === "closed" || state === "closing" || state === "locked" || state === "off" ? "chiuso" : "aperto";
    case "termostato": {
      const action = typeof entity?.attributes?.hvac_action === "string" ? (entity.attributes.hvac_action as string).toLowerCase() : "";
      if (state === "off" || state === "unavailable" || state === "unknown" || state === "") return "spento";
      if (action === "heating" || (!action && state === "heat")) return "caldo";
      if (action === "cooling" || (!action && state === "cool")) return "freddo";
      return "spento";
    }
    case "ingresso":
    case "uscita":
    case "riposino":
    case "buongiorno":
    case "buonanotte":
    case "pulizie":
      return active || state === "on" ? "on" : "off";
    default:
      return state === "on" ? "on" : "off";
  }
}

/** Immagine della libreria: se manca quella dello stato, per le scene si usa l'altra, così una sola immagine basta. */
export function pickCardArt(library: CardArtLibrary | null | undefined, kind: CardArtKind, state: string): string | undefined {
  const files = library?.[kind];
  if (!files) return undefined;
  const direct = files[state];
  if (direct) return direct;
  if (cardArtDef(kind)?.group === "scene") return files.on ?? files.off;
  return undefined;
}

export function cardArtFileStem(kind: string, state: string): string {
  return `${kind}-${state}`;
}
