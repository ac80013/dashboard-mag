"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2, Upload, X } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";

type LibraryImage = { name: string; url: string; version: number };

/** Libreria delle immagini: carichi PNG, JPG, GIF, WebP o SVG (anche animati) e le scegli per card e icone. */
export function ImageLibraryPicker({
  value,
  onChange,
  compact = false,
}: {
  value?: string;
  onChange: (url: string | undefined) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/library", { cache: "no-store" });
      const data = (await res.json()) as { images?: LibraryImage[] };
      setImages(data.images ?? []);
    } catch {
      setError(t("library.error"));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    let lastSaved: string | undefined;
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append("file", file);
      try {
        const res = await fetch("/api/library", { method: "POST", body: form });
        const data = (await res.json().catch(() => null)) as { error?: string; saved?: string[] } | null;
        if (!res.ok) setError(data?.error ?? t("library.error"));
        else lastSaved = data?.saved?.[0] ?? lastSaved;
      } catch {
        setError(t("library.error"));
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
    await load();
    if (lastSaved) onChange(`/api/library/image?name=${encodeURIComponent(lastSaved)}`);
  }

  async function remove(img: LibraryImage) {
    if (!window.confirm(t("library.confirmDelete"))) return;
    await fetch(`/api/library/image?name=${encodeURIComponent(img.name)}`, { method: "DELETE" }).catch(() => undefined);
    if (value === img.url) onChange(undefined);
    await load();
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.gif,.webp,.svg,.avif,image/*"
          multiple
          className="hidden"
          onChange={(e) => void upload(e.target.files)}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-[#111827]"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden />
          {busy ? t("library.uploading") : t("library.upload")}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            {t("library.remove")}
          </button>
        ) : null}
      </div>
      {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : null}
      {images.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("library.empty")}</p>
      ) : (
        <ul className={compact ? "grid grid-cols-5 gap-1.5" : "grid grid-cols-4 gap-2"}>
          {images.map((img) => {
            const selected = value === img.url;
            return (
              <li key={img.name} className="group relative">
                <button
                  type="button"
                  onClick={() => onChange(img.url)}
                  title={img.name}
                  className={`block aspect-square w-full overflow-hidden rounded-lg border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#fff_0%_50%)] bg-[length:12px_12px] ${
                    selected ? "border-[#4700B5] ring-2 ring-[#4700B5]/40" : "border-gray-200 dark:border-white/10"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={withBasePath(img.url)} alt={img.name} className="h-full w-full object-contain" loading="lazy" />
                </button>
                <button
                  type="button"
                  onClick={() => void remove(img)}
                  aria-label={t("library.delete")}
                  className="absolute right-0.5 top-0.5 hidden h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white group-hover:flex"
                >
                  <Trash2 className="h-3 w-3" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
