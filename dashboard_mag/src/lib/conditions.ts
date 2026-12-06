import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useEntityStateStore } from "@/stores/entity-state-store";

/**
 * Condizioni per card e pillole: usate sia per cambiare l'aspetto di una pillola
 * (colore, icona, testo) sia per decidere se una card è visibile.
 */
export const CONDITION_OPERATORS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "between",
  "contains",
  "not_contains",
  "in",
  "not_in",
  "active",
  "inactive",
  "empty",
  "not_empty",
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

/** Operatori che non hanno bisogno di un valore da confrontare. */
export const OPERATORS_WITHOUT_VALUE: readonly string[] = ["active", "inactive", "empty", "not_empty"];

/** Una condizione: cosa guardare (stato o attributo, di questa entità o di un'altra) e come confrontarlo. */
export type ConditionRule = {
  /** Entità da controllare. Se vuota si usa quella della card. */
  entity_id?: string;
  /** Attributo da controllare. Se vuoto si usa lo stato. */
  attribute?: string;
  operator: string;
  value?: string;
  /** Secondo valore (solo per "tra"). */
  value2?: string;
};

/** Una condizione che cambia l'aspetto di una pillola. */
export type EffectCondition = ConditionRule & {
  color?: string;
  icon?: string;
  text?: string;
};

export type VisibilityConfig = {
  /** "all" = tutte le condizioni devono essere vere (default), "any" = basta una. */
  mode?: "all" | "any";
  rules: ConditionRule[];
};

type EntityLike = { state: string; attributes: Record<string, unknown> } | undefined;
export type EntityLookup = (entityId: string) => EntityLike;

const ACTIVE_STATES = new Set([
  "on", "open", "opening", "playing", "home", "heat", "cool", "heating", "cooling", "heat_cool",
  "armed_home", "armed_away", "armed_night", "armed_vacation", "armed_custom_bypass",
  "true", "active", "detected", "running", "buffering", "charging",
]);
const INACTIVE_STATES = new Set([
  "off", "closed", "closing", "idle", "paused", "standby", "not_home", "false", "disarmed",
  "clear", "stopped", "inactive",
]);
const EMPTY_VALUES = new Set(["", "none", "null", "unknown", "unavailable", "[]", "{}"]);
const LEGACY_OPERATORS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "contains"]);

function stringifyValue(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(stringifyValue).join(",");
  try {
    return JSON.stringify(v);
  } catch {
    return "";
  }
}

/** Legge lo stato o un attributo dell'entità come testo. */
export function readEntityValue(entity: EntityLike, attribute?: string): string {
  if (!entity) return "";
  const attr = attribute?.trim();
  if (attr) return stringifyValue(entity.attributes?.[attr]);
  return entity.state ?? "";
}

function toNumber(text: string | undefined): number | null {
  if (text == null) return null;
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function splitList(text: string | undefined): string[] {
  return (text ?? "")
    .split(/[,;]/)
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x !== "");
}

/** Confronta un valore con la condizione. */
export function compareValue(raw: string, operator: string, value = "", value2 = ""): boolean {
  const lower = raw.trim().toLowerCase();
  const v1 = value.trim().toLowerCase();
  // Compatibilità: con le condizioni "classiche" un'entità non disponibile non corrisponde mai,
  // a meno che non si cerchi proprio quello stato.
  if ((lower === "unavailable" || lower === "unknown") && LEGACY_OPERATORS.has(operator) && !(operator === "eq" && v1 === lower)) {
    return false;
  }
  const num = toNumber(raw);
  const n1 = toNumber(value);
  switch (operator) {
    case "eq":
      return num != null && n1 != null ? num === n1 : lower === v1;
    case "neq":
      return num != null && n1 != null ? num !== n1 : lower !== v1;
    case "gt":
      return num != null && n1 != null && num > n1;
    case "gte":
      return num != null && n1 != null && num >= n1;
    case "lt":
      return num != null && n1 != null && num < n1;
    case "lte":
      return num != null && n1 != null && num <= n1;
    case "between": {
      const n2 = toNumber(value2);
      if (num == null || n1 == null || n2 == null) return false;
      return num >= Math.min(n1, n2) && num <= Math.max(n1, n2);
    }
    case "contains":
      return v1 !== "" && lower.includes(v1);
    case "not_contains":
      return v1 === "" || !lower.includes(v1);
    case "in":
      return splitList(value).includes(lower);
    case "not_in":
      return !splitList(value).includes(lower);
    case "active":
      return ACTIVE_STATES.has(lower);
    case "inactive":
      return INACTIVE_STATES.has(lower);
    case "empty":
      return EMPTY_VALUES.has(lower);
    case "not_empty":
      return !EMPTY_VALUES.has(lower);
    default:
      return false;
  }
}

/** Una condizione è completa se ha un operatore valido e, quando serve, un valore. */
export function isRuleUsable(rule: ConditionRule): boolean {
  if (!rule || !(CONDITION_OPERATORS as readonly string[]).includes(rule.operator)) return false;
  if (OPERATORS_WITHOUT_VALUE.includes(rule.operator)) return true;
  if (rule.operator === "between") return (rule.value ?? "").trim() !== "" && (rule.value2 ?? "").trim() !== "";
  return (rule.value ?? "").trim() !== "";
}

export function evaluateRule(rule: ConditionRule, ownEntityId: string | undefined, lookup: EntityLookup): boolean {
  const entityId = rule.entity_id?.trim() || ownEntityId;
  if (!entityId) return false;
  return compareValue(readEntityValue(lookup(entityId), rule.attribute), rule.operator, rule.value, rule.value2);
}

/** La prima condizione vera di una pillola (o null). */
export function matchEffectCondition<T extends EffectCondition>(
  conditions: readonly T[] | undefined,
  ownEntityId: string,
  lookup: EntityLookup
): T | null {
  if (!conditions?.length) return null;
  for (const c of conditions) {
    if (!isRuleUsable(c)) continue;
    if (evaluateRule(c, ownEntityId, lookup)) return c;
  }
  return null;
}

/** Una card è visibile se non ha regole oppure se le regole sono soddisfatte. */
export function isVisibleByRules(
  visibility: VisibilityConfig | undefined,
  ownEntityId: string | undefined,
  lookup: EntityLookup
): boolean {
  const rules = (visibility?.rules ?? []).filter(isRuleUsable);
  if (rules.length === 0) return true;
  const results = rules.map((r) => evaluateRule(r, ownEntityId, lookup));
  return visibility?.mode === "any" ? results.some(Boolean) : results.every(Boolean);
}

type WithVisibility = { id: string; entity_id?: string; visibility?: VisibilityConfig };

/**
 * Elenco delle card visibili. In modalità modifica sono sempre tutte visibili,
 * così si possono modificare. Si aggiorna solo quando cambia una visibilità.
 */
export function useVisibleWidgetIds(widgets: readonly WithVisibility[], editMode: boolean): Set<string> {
  const flags = useEntityStateStore(
    useShallow((s) => widgets.map((w) => (editMode || isVisibleByRules(w.visibility, w.entity_id, (id) => s.states[id]) ? 1 : 0)))
  );
  return useMemo(() => new Set(widgets.filter((_, i) => flags[i] === 1).map((w) => w.id)), [widgets, flags]);
}

/** Condizione che corrisponde allo stato attuale di una pillola o di un sensore (si aggiorna da sola). */
export function useMatchedEffect<T extends EffectCondition>(conditions: readonly T[] | undefined, entityId: string): T | null {
  const states = useEntityStateStore((s) => s.states);
  return useMemo(() => matchEffectCondition(conditions, entityId, (id) => states[id]), [conditions, entityId, states]);
}
