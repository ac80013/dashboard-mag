import { evaluateRule, isRuleUsable, type ConditionRule, type EntityLookup } from "@/lib/conditions";

/** Immagine dietro una card, anche diversa in base allo stato (acceso/spento, aperto/chiuso, a casa/fuori casa...). */
export type CardBackground = {
  /** Immagine mostrata quando nessuna condizione è vera. */
  default?: string;
  /** Immagini per condizione: vale la prima condizione vera. */
  rules?: Array<ConditionRule & { url?: string }>;
  fit?: "cover" | "contain";
  /** Quanto scurire l'immagine (0-70%) per leggere meglio il testo. */
  dim?: number;
  /** Colore del testo sopra l'immagine. */
  text?: "auto" | "light" | "dark";
};

export function backgroundHasImages(bg: CardBackground | undefined): boolean {
  if (!bg) return false;
  return !!bg.default || (bg.rules ?? []).some((r) => !!r.url && isRuleUsable(r));
}

/** Immagine da mostrare adesso per questa card. */
export function pickBackgroundUrl(bg: CardBackground | undefined, ownEntityId: string | undefined, lookup: EntityLookup): string | undefined {
  if (!bg) return undefined;
  for (const rule of bg.rules ?? []) {
    if (!rule.url || !isRuleUsable(rule)) continue;
    if (evaluateRule(rule, ownEntityId, lookup)) return rule.url;
  }
  return bg.default || undefined;
}

/** Toglie le regole incomplete; senza immagini non resta nulla. */
export function normalizeBackground(bg: CardBackground | undefined): CardBackground | undefined {
  if (!bg) return undefined;
  const rules = (bg.rules ?? []).filter((r) => !!r.url && isRuleUsable(r));
  if (!bg.default && rules.length === 0) return undefined;
  return {
    default: bg.default || undefined,
    rules,
    fit: bg.fit === "contain" ? "contain" : "cover",
    dim: Math.min(70, Math.max(0, Math.round(bg.dim ?? 0))),
    text: bg.text === "light" || bg.text === "dark" ? bg.text : "auto",
  };
}
