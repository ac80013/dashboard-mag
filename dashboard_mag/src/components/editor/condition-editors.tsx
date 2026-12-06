"use client";

import { useMemo } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { CARD_ICONS, CARD_ICON_OPTIONS } from "@/components/widgets/card-icons";
import {
  CONDITION_OPERATORS,
  OPERATORS_WITHOUT_VALUE,
  isRuleUsable,
  type ConditionRule,
  type EffectCondition,
  type VisibilityConfig,
} from "@/lib/conditions";

const INPUT =
  "w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-900 placeholder-gray-400 dark:border-white/10 dark:bg-white/5 dark:text-gray-200";
const LABEL = "mb-0.5 block text-[11px] font-medium text-gray-500 dark:text-gray-400";

/** Elenco delle entità per i suggerimenti (id + nome). */
function useEntityOptions() {
  const states = useEntityStateStore((s) => s.states);
  return useMemo(
    () =>
      Object.values(states)
        .map((e) => ({ id: e.entity_id, name: String((e.attributes as { friendly_name?: unknown })?.friendly_name ?? "") }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    [states]
  );
}

export function RuleFields({
  rule,
  listId,
  ownEntityId,
  onChange,
}: {
  rule: ConditionRule;
  listId: string;
  ownEntityId?: string;
  onChange: (patch: Partial<EffectCondition>) => void;
}) {
  const { t } = useTranslation();
  const states = useEntityStateStore((s) => s.states);
  const targetId = rule.entity_id?.trim() || ownEntityId || "";
  const attributeNames = useMemo(
    () => Object.keys(states[targetId]?.attributes ?? {}).sort(),
    [states, targetId]
  );
  const needsValue = !OPERATORS_WITHOUT_VALUE.includes(rule.operator);
  const attrListId = `${listId}-attrs`;
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={LABEL}>{t("cond.entity")}</label>
          <input
            className={INPUT}
            list="cond-entities"
            value={rule.entity_id ?? ""}
            placeholder={t("cond.entityPlaceholder")}
            onChange={(e) => onChange({ entity_id: e.target.value })}
          />
        </div>
        <div>
          <label className={LABEL}>{t("cond.attribute")}</label>
          <input
            className={INPUT}
            list={attrListId}
            value={rule.attribute ?? ""}
            placeholder={t("cond.attributePlaceholder")}
            onChange={(e) => onChange({ attribute: e.target.value })}
          />
          <datalist id={attrListId}>
            {attributeNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
      </div>
      <div className={needsValue ? "grid grid-cols-[1.4fr_1fr] gap-2" : ""}>
        <div>
          <label className={LABEL}>{t("cond.operator")}</label>
          <select className={INPUT} value={rule.operator} onChange={(e) => onChange({ operator: e.target.value })}>
            {CONDITION_OPERATORS.map((op) => (
              <option key={op} value={op}>
                {t(`cond.op.${op}`)}
              </option>
            ))}
          </select>
        </div>
        {needsValue ? (
          <div className={rule.operator === "between" ? "grid grid-cols-[1fr_auto_1fr] items-end gap-1.5" : ""}>
            <div>
              <label className={LABEL}>{t("cond.value")}</label>
              <input className={INPUT} value={rule.value ?? ""} onChange={(e) => onChange({ value: e.target.value })} />
            </div>
            {rule.operator === "between" ? (
              <>
                <span className="pb-2 text-xs text-gray-500">{t("cond.and")}</span>
                <input className={INPUT} value={rule.value2 ?? ""} onChange={(e) => onChange({ value2: e.target.value })} />
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function EntityDatalist() {
  const options = useEntityOptions();
  return (
    <datalist id="cond-entities">
      {options.slice(0, 4000).map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </datalist>
  );
}

/** Condizioni che cambiano l'aspetto di una pillola: colore, icona e testo. */
export function EffectConditionsEditor({
  conditions,
  onChange,
  ownEntityId,
  colors,
  withIcon = false,
  withText = false,
}: {
  conditions: EffectCondition[] | undefined;
  onChange: (next: EffectCondition[]) => void;
  ownEntityId?: string;
  colors: readonly string[];
  withIcon?: boolean;
  withText?: boolean;
}) {
  const { t } = useTranslation();
  const rows = conditions ?? [];
  const iconNames = useMemo(() => CARD_ICON_OPTIONS, []);
  const update = (idx: number, patch: Partial<EffectCondition>) =>
    onChange(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      <EntityDatalist />
      <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{t("cond.effects.title")}</p>
      <p className="text-[11px] text-gray-400 dark:text-gray-500">{t("cond.effects.hint")}</p>
      {rows.map((cond, idx) => (
        <div key={idx} className="space-y-2 rounded-xl border border-gray-200 p-2.5 dark:border-white/10">
          <RuleFields rule={cond} listId={`cond-effect-${idx}`} ownEntityId={ownEntityId} onChange={(patch) => update(idx, patch)} />
          <div className={withIcon || withText ? "grid grid-cols-3 gap-2" : "grid grid-cols-1 gap-2"}>
            <div>
              <label className={LABEL}>{t("cond.color")}</label>
              <select className={INPUT} value={cond.color ?? ""} onChange={(e) => update(idx, { color: e.target.value })}>
                <option value="">{t("cond.noChange")}</option>
                {colors.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {withIcon ? (
              <div>
                <label className={LABEL}>{t("cond.icon")}</label>
                <input
                  className={INPUT}
                  list="cond-icons"
                  value={cond.icon ?? ""}
                  placeholder={t("cond.noChange")}
                  onChange={(e) => update(idx, { icon: e.target.value })}
                />
              </div>
            ) : null}
            {withText ? (
              <div>
                <label className={LABEL}>{t("cond.text")}</label>
                <input
                  className={INPUT}
                  value={cond.text ?? ""}
                  placeholder={t("cond.textPlaceholder")}
                  onChange={(e) => update(idx, { text: e.target.value })}
                />
              </div>
            ) : null}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onChange(rows.filter((_, i) => i !== idx))}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
              aria-label={t("cond.remove")}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              {t("cond.remove")}
            </button>
          </div>
        </div>
      ))}
      {withIcon ? (
        <datalist id="cond-icons">
          {iconNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      ) : null}
      <button
        type="button"
        onClick={() => onChange([...rows, { operator: "eq", value: "", color: colors[0] ?? "green" }])}
        className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-xs text-gray-600 hover:bg-gray-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/5"
      >
        {"+ " + t("cond.add")}
      </button>
    </div>
  );
}

/** Condizioni di visibilità: la card si vede solo quando sono vere. */
export function VisibilityEditor({
  value,
  onChange,
  ownEntityId,
}: {
  value: VisibilityConfig | undefined;
  onChange: (next: VisibilityConfig | undefined) => void;
  ownEntityId?: string;
}) {
  const { t } = useTranslation();
  const rules = value?.rules ?? [];
  const setRules = (next: ConditionRule[]) => onChange({ mode: value?.mode ?? "all", rules: next });
  const update = (idx: number, patch: Partial<ConditionRule>) =>
    setRules(rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      <EntityDatalist />
      <p className="text-xs text-gray-500 dark:text-gray-400">{t("visibility.hint")}</p>
      {rules.length === 0 ? (
        <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs font-medium text-gray-600 dark:bg-white/5 dark:text-gray-300">
          {t("visibility.always")}
        </p>
      ) : null}
      {rules.length > 1 ? (
        <select
          className={INPUT}
          value={value?.mode ?? "all"}
          onChange={(e) => onChange({ mode: e.target.value === "any" ? "any" : "all", rules })}
        >
          <option value="all">{t("visibility.modeAll")}</option>
          <option value="any">{t("visibility.modeAny")}</option>
        </select>
      ) : null}
      {rules.map((rule, idx) => (
        <div key={idx} className="space-y-2 rounded-xl border border-gray-200 p-2.5 dark:border-white/10">
          <RuleFields rule={rule} listId={`cond-vis-${idx}`} ownEntityId={ownEntityId} onChange={(patch) => update(idx, patch)} />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-gray-400">{isRuleUsable(rule) ? "" : t("visibility.incomplete")}</span>
            <button
              type="button"
              onClick={() => setRules(rules.filter((_, i) => i !== idx))}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
              aria-label={t("cond.remove")}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              {t("cond.remove")}
            </button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setRules([...rules, { operator: "active" }])}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
        >
          {t("visibility.quickActive")}
        </button>
        <button
          type="button"
          onClick={() => setRules([...rules, { operator: "eq", value: "playing" }])}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
        >
          {t("visibility.quickPlaying")}
        </button>
        <button
          type="button"
          onClick={() => setRules([...rules, { operator: "eq", value: "" }])}
          className="rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/5"
        >
          {"+ " + t("cond.add")}
        </button>
      </div>
    </div>
  );
}

/** Toglie le condizioni incomplete; se non ne restano la card è sempre visibile. */
export function normalizeVisibility(value: VisibilityConfig | undefined): VisibilityConfig | undefined {
  const rules = (value?.rules ?? []).filter(isRuleUsable);
  if (rules.length === 0) return undefined;
  return { mode: value?.mode === "any" ? "any" : "all", rules };
}
