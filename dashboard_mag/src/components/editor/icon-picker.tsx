"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "@/hooks/use-translation";
import { CARD_ICONS, CARD_ICON_OPTIONS, allLucideIconNames, isImageIconName, loadAllLucideIcons } from "@/components/widgets/card-icons";
import { ImageLibraryPicker } from "@/components/editor/image-library-picker";

const IMG_PREFIX = "img:";

/** Scelta dell'icona: tutte le icone Lucide (circa 1400), oppure un'immagine tua (PNG, GIF, WebP, SVG). */
export function IconPicker({ value, onChange }: { value?: string; onChange: (icon: string | undefined) => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"icons" | "image">(isImageIconName(value) ? "image" : "icons");
  const [query, setQuery] = useState("");
  const [, tick] = useState(0);
  useEffect(() => {
    void loadAllLucideIcons().then(() => tick((n) => n + 1));
  }, []);

  const names = useMemo(() => {
    const all = allLucideIconNames();
    const q = query.trim().toLowerCase().replace(/[\s_-]+/g, "");
    if (!q) return CARD_ICON_OPTIONS.length ? CARD_ICON_OPTIONS : all.slice(0, 120);
    return all.filter((n) => n.toLowerCase().includes(q)).slice(0, 160);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, allLucideIconNames().length]);

  const Preview = value ? CARD_ICONS[value] : undefined;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-gray-200">
          {Preview ? <Preview className="h-5 w-5" aria-hidden /> : <span className="text-xs text-gray-400">—</span>}
        </div>
        <div className="flex gap-1 rounded-lg bg-gray-100 p-0.5 text-xs dark:bg-white/5">
          {(["icons", "image"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-2.5 py-1 font-medium ${mode === m ? "bg-white text-gray-900 shadow-sm dark:bg-white/15 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}
            >
              {t(`icon.mode.${m}`)}
            </button>
          ))}
        </div>
        {value ? (
          <button type="button" onClick={() => onChange(undefined)} className="text-xs text-gray-500 underline dark:text-gray-400">
            {t("icon.default")}
          </button>
        ) : null}
      </div>
      {mode === "icons" ? (
        <>
          <input
            className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-white/5 dark:text-gray-200"
            placeholder={t("icon.search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto">
            {names.map((name) => {
              const Icon = CARD_ICONS[name];
              return (
                <li key={name}>
                  <button
                    type="button"
                    title={name}
                    onClick={() => onChange(name)}
                    className={`flex aspect-square w-full items-center justify-center rounded-md border text-gray-700 dark:text-gray-200 ${
                      value === name ? "border-[#4700B5] bg-[#4700B5]/10" : "border-transparent hover:bg-gray-100 dark:hover:bg-white/10"
                    }`}
                  >
                    {Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <ImageLibraryPicker
          compact
          value={isImageIconName(value) ? value!.slice(IMG_PREFIX.length) : undefined}
          onChange={(url) => onChange(url ? `${IMG_PREFIX}${url}` : undefined)}
        />
      )}
    </div>
  );
}
