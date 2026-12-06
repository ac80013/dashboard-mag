"use client";

import { Trash2 } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { ImageLibraryPicker } from "@/components/editor/image-library-picker";
import { IconPicker } from "@/components/editor/icon-picker";
import { EntityDatalist, RuleFields } from "@/components/editor/condition-editors";
import type { CardBackground } from "@/lib/card-background";
import { CARD_ART_DEFS } from "@/lib/card-art";
import { useCardArt } from "@/hooks/use-card-art";
import { withBasePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";

const SEGMENT = "rounded-md px-2.5 py-1 text-xs font-medium";

/** Aspetto di una card: icona (o immagine) e immagine di sfondo, anche diversa in base allo stato. */
export function AppearanceEditor({
  icon,
  onIconChange,
  background,
  onBackgroundChange,
  ownEntityId,
  showIcon = true,
  showArt = false,
  artKind,
  onArtKindChange,
}: {
  icon?: string;
  onIconChange: (icon: string | undefined) => void;
  background?: CardBackground;
  onBackgroundChange: (bg: CardBackground | undefined) => void;
  ownEntityId?: string;
  showIcon?: boolean;
  /** Mostra la scelta dell'immagine della libreria «Immagini card». */
  showArt?: boolean;
  artKind?: string;
  onArtKindChange?: (kind: string | undefined) => void;
}) {
  const { t } = useTranslation();
  const artLibrary = useCardArt();
  const bg: CardBackground = background ?? {};
  const rules = bg.rules ?? [];
  const set = (patch: Partial<CardBackground>) => onBackgroundChange({ ...bg, ...patch });
  const setRule = (idx: number, patch: Record<string, unknown>) =>
    set({ rules: rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)) });
  return (
    <div className="space-y-5">
      <EntityDatalist />
      {showArt && onArtKindChange ? (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Immagine della libreria</h4>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {[
              { value: "", label: "Automatica" },
              { value: "none", label: "Nessuna" },
            ].map((o) => (
              <button
                key={o.value || "auto"}
                type="button"
                onClick={() => onArtKindChange(o.value || undefined)}
                className={cn(
                  "flex h-20 items-center justify-center rounded-xl border px-2 text-center text-xs font-medium transition-colors",
                  (artKind ?? "") === o.value
                    ? "border-[#4700B5] bg-[#4700B5]/10 text-gray-900 dark:border-[#8357BE] dark:bg-[#8357BE]/15 dark:text-white"
                    : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-white/10 dark:bg-white/5 dark:text-gray-300"
                )}
              >
                {o.label}
              </button>
            ))}
            {CARD_ART_DEFS.filter((d) => artLibrary[d.kind]).map((d) => {
              const files = artLibrary[d.kind] ?? {};
              const thumb = files.on ?? files.aperta ?? files.aperto ?? files.caldo ?? Object.values(files)[0];
              return (
                <button
                  key={d.kind}
                  type="button"
                  onClick={() => onArtKindChange(d.kind)}
                  className={cn(
                    "relative h-20 overflow-hidden rounded-xl border text-left transition-colors",
                    artKind === d.kind
                      ? "border-[#4700B5] ring-2 ring-[#4700B5]/40 dark:border-[#8357BE]"
                      : "border-gray-200 hover:border-gray-300 dark:border-white/10"
                  )}
                  aria-label={d.label}
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={withBasePath(thumb)} alt="" className="h-full w-full object-cover" draggable={false} />
                  ) : null}
                  <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">{d.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Scegli una foto della libreria (Impostazioni → Immagini card): cambia da sola con lo stato della card. «Automatica» sceglie in base a tipo e nome.
          </p>
        </section>
      ) : null}
      {showIcon ? (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t("appearance.icon")}</h4>
          <IconPicker value={icon} onChange={onIconChange} />
        </section>
      ) : null}

      <section className="space-y-3">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{t("appearance.background")}</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("appearance.backgroundHint")}</p>

        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-600 dark:text-gray-300">{t("appearance.defaultImage")}</p>
          <ImageLibraryPicker compact value={bg.default} onChange={(url) => set({ default: url })} />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-gray-600 dark:text-gray-300">{t("appearance.byState")}</p>
          {rules.map((rule, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-gray-200 p-2.5 dark:border-white/10">
              <RuleFields rule={rule} listId={`bg-rule-${idx}`} ownEntityId={ownEntityId} onChange={(patch) => setRule(idx, patch)} />
              <ImageLibraryPicker compact value={rule.url} onChange={(url) => setRule(idx, { url })} />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => set({ rules: rules.filter((_, i) => i !== idx) })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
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
              onClick={() => set({ rules: [...rules, { operator: "active" }] })}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
            >
              {t("appearance.whenActive")}
            </button>
            <button
              type="button"
              onClick={() => set({ rules: [...rules, { operator: "inactive" }] })}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
            >
              {t("appearance.whenInactive")}
            </button>
            <button
              type="button"
              onClick={() => set({ rules: [...rules, { operator: "eq", value: "" }] })}
              className="rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50 dark:border-white/20 dark:text-gray-300 dark:hover:bg-white/5"
            >
              {"+ " + t("cond.add")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="mb-1 text-[11px] font-medium text-gray-500 dark:text-gray-400">{t("appearance.fit")}</p>
            <div className="flex gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-white/5">
              {(["cover", "contain"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => set({ fit: f })}
                  className={`${SEGMENT} flex-1 ${(bg.fit ?? "cover") === f ? "bg-white text-gray-900 shadow-sm dark:bg-white/15 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}
                >
                  {t(`appearance.fit.${f}`)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-medium text-gray-500 dark:text-gray-400">{t("appearance.text")}</p>
            <div className="flex gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-white/5">
              {(["auto", "light", "dark"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => set({ text: m })}
                  className={`${SEGMENT} flex-1 ${(bg.text ?? "auto") === m ? "bg-white text-gray-900 shadow-sm dark:bg-white/15 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}
                >
                  {t(`appearance.text.${m}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] font-medium text-gray-500 dark:text-gray-400">
            <span>{t("appearance.dim")}</span>
            <span>{bg.dim ?? 0}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={70}
            step={5}
            value={bg.dim ?? 0}
            onChange={(e) => set({ dim: Number(e.target.value) })}
            className="w-full accent-[#4700B5]"
          />
        </div>
      </section>
    </div>
  );
}
