"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Film, ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";
import { PhoneUploadQr } from "@/components/settings/phone-upload-qr";

type Photo = { name: string; size: number; version: number; kind?: "image" | "video" };

/** Riduce le foto molto grandi (oltre 4 MB) a un lato massimo di 2560 px: più veloci da caricare e più leggere per il tablet. */
async function shrinkIfLarge(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 4 * 1024 * 1024 || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Gestione delle foto nella cartella media/screensaver: caricamento, elenco ed eliminazione. */
export function ScreensaverFolderPanel({
  phoneHint = false,
  variant = "settings",
}: { phoneHint?: boolean; variant?: "settings" | "phone" } = {}) {
  const { t } = useTranslation();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [dir, setDir] = useState("");
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/screensaver/photos", { cache: "no-store" });
      const data = (await res.json()) as { photos?: Photo[]; dir?: string; error?: string };
      setPhotos(data.photos ?? []);
      if (data.dir) setDir(data.dir);
      setError(res.ok ? null : (data.error ?? t("settings.screensaver.folder.error")));
    } catch {
      setError(t("settings.screensaver.folder.error"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setError(null);
    setProgress({ done: 0, total: list.length });
    for (let i = 0; i < list.length; i++) {
      const form = new FormData();
      form.append("file", await shrinkIfLarge(list[i]));
      try {
        const res = await fetch("/api/screensaver/photos", { method: "POST", body: form });
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as { error?: string } | null;
          setError(data?.error ?? t("settings.screensaver.folder.error"));
        }
      } catch {
        setError(t("settings.screensaver.folder.error"));
      }
      setProgress({ done: i + 1, total: list.length });
    }
    setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
    await load();
  }

  async function handleDelete(name: string) {
    if (!window.confirm(t("settings.screensaver.folder.confirmDelete"))) return;
    try {
      const res = await fetch(`/api/screensaver/photo?name=${encodeURIComponent(name)}`, { method: "DELETE" });
      if (!res.ok) setError(t("settings.screensaver.folder.error"));
    } catch {
      setError(t("settings.screensaver.folder.error"));
    }
    await load();
  }

  const uploading = progress != null;

  if (variant === "phone") {
    const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;
    return (
      <div className="space-y-5">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="relative flex w-full flex-col items-center gap-3 overflow-hidden rounded-[28px] bg-gradient-to-br from-emerald-500 to-teal-600 px-6 py-8 text-white shadow-xl shadow-emerald-900/40 ring-1 ring-white/20 transition active:scale-[0.98] disabled:opacity-90"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/25">
            {uploading ? <Loader2 className="h-8 w-8 animate-spin" aria-hidden /> : <ImagePlus className="h-8 w-8" aria-hidden />}
          </span>
          <span className="text-xl font-bold tracking-tight">
            {uploading
              ? t("settings.screensaver.folder.uploading")
                  .replace("{n}", String(Math.min((progress?.done ?? 0) + 1, progress?.total ?? 1)))
                  .replace("{total}", String(progress?.total ?? 0))
              : t("settings.screensaver.folder.upload")}
          </span>
          <span className="text-sm text-white/80">{t("carica.pickHint")}</span>
          {uploading ? (
            <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/20">
              <span className="block h-full bg-white transition-[width] duration-300" style={{ width: `${pct}%` }} />
            </span>
          ) : null}
        </button>

        {error ? <p className="rounded-2xl bg-red-500/15 p-3 text-sm text-red-200 ring-1 ring-red-400/30">{error}</p> : null}

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">{t("carica.yourFiles")}</h2>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums text-white/80">{photos.length}</span>
        </div>

        {loading ? (
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-white/50" aria-hidden />
        ) : photos.length === 0 ? (
          <p className="rounded-2xl bg-white/[0.06] p-5 text-center text-sm text-white/60 ring-1 ring-white/10">
            {t("settings.screensaver.folder.empty")}
          </p>
        ) : (
          <ul className="grid grid-cols-3 gap-2">
            {photos.map((photo) => (
              <li key={photo.name} className="relative aspect-square overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/10">
                {photo.kind === "video" ? (
                  <>
                    <video
                      src={`${withBasePath(`/api/screensaver/photo?name=${encodeURIComponent(photo.name)}&v=${photo.version}`)}#t=0.5`}
                      preload="metadata"
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                      aria-label={photo.name}
                    />
                    <span className="pointer-events-none absolute bottom-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white">
                      <Film className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  </>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={withBasePath(`/api/screensaver/photo?name=${encodeURIComponent(photo.name)}&w=300&v=${photo.version}`)}
                    alt={photo.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(photo.name)}
                  className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur transition active:scale-90 active:bg-red-600"
                  aria-label={t("settings.screensaver.folder.delete")}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-3 rounded-[14px] border-2 border-black/[0.04] bg-white p-4 dark:border-white/10 dark:bg-[#1b1a21]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          {t("settings.screensaver.folder.count").replace("{n}", String(photos.length))}
        </p>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-[#111827]"
          >
            <Upload className="h-4 w-4" aria-hidden />
            {uploading
              ? t("settings.screensaver.folder.uploading")
                  .replace("{n}", String(Math.min((progress?.done ?? 0) + 1, progress?.total ?? 1)))
                  .replace("{total}", String(progress?.total ?? 0))
              : t("settings.screensaver.folder.upload")}
          </button>
        </div>
      </div>

      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      {loading ? null : photos.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("settings.screensaver.folder.empty")}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo) => (
            <li key={photo.name} className="group relative aspect-square overflow-hidden rounded-xl bg-black/5 dark:bg-white/10">
              {photo.kind === "video" ? (
                <>
                  <video
                    src={`${withBasePath(`/api/screensaver/photo?name=${encodeURIComponent(photo.name)}&v=${photo.version}`)}#t=0.5`}
                    preload="metadata"
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                    aria-label={photo.name}
                  />
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white">
                    <Film className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={withBasePath(`/api/screensaver/photo?name=${encodeURIComponent(photo.name)}&w=300&v=${photo.version}`)}
                  alt={photo.name}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => void handleDelete(photo.name)}
                className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-red-600"
                aria-label={t("settings.screensaver.folder.delete")}
                title={t("settings.screensaver.folder.delete")}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
        {t("settings.screensaver.folder.hint")}
        {dir ? <span className="block font-mono">{dir}</span> : null}
      </p>
      {phoneHint ? <PhoneUploadQr /> : null}
    </div>
  );
}
