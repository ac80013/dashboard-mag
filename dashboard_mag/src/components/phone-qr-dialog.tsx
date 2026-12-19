"use client";

import { createPortal } from "react-dom";
import { Image as ImageIcon, Music, X } from "lucide-react";
import { usePhoneQr, type PhoneQrTarget } from "@/components/phone-qr";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { useMusicAssistantStore } from "@/stores/music-assistant-store";
import { useMusicPlayerStore } from "@/stores/music-player-store";

/** Finestra con il QR per collegare il telefono alla musica o alle foto e video del salvaschermo. */
export function PhoneQrDialog({ target, onClose }: { target: PhoneQrTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const selectedQueueId = useMusicPlayerStore((s) => s.selectedQueueId);
  // La musica parte dall'altoparlante scelto su questo tablet.
  const extra: Record<string, string> = target === "musica" && selectedQueueId ? { p: selectedQueueId } : {};
  // Il telefono vede solo gli altoparlanti abilitati su questo tablet (nessuno scelto = tutti).
  const allowedSpeakerIds = useMusicAssistantStore((s) => s.allowedSpeakerIds);
  const linkQuery =
    target === "musica" && allowedSpeakerIds.length > 0 ? `?s=${encodeURIComponent(allowedSpeakerIds.join(","))}` : "";
  const { svg, address, state } = usePhoneQr(target, extra, true, linkQuery);
  const music = target === "musica";
  if (typeof document === "undefined") return null;
  // I gesti nella finestra non devono arrivare alla pillola sotto (pressione lunga = modifica).
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return createPortal(
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={music ? t("qrpill.musicTitle") : t("qrpill.photosTitle")}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onPointerDown={stop}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
    >
      <div
        className="relative w-full max-w-sm overflow-hidden rounded-[28px] bg-[#16151a] p-6 text-center text-white shadow-2xl ring-1 ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 h-40",
            music
              ? "bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.35),transparent_70%)]"
              : "bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.30),transparent_70%)]"
          )}
        />
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          aria-label={t("music.close")}
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
        <div className="relative">
          <span
            className={cn(
              "mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ring-1 ring-white/15",
              music ? "bg-indigo-500/30" : "bg-emerald-500/30"
            )}
          >
            {music ? <Music className="h-6 w-6" aria-hidden /> : <ImageIcon className="h-6 w-6" aria-hidden />}
          </span>
          <p className="mt-3 px-6 text-xl font-bold tracking-tight">{music ? t("qrpill.musicTitle") : t("qrpill.photosTitle")}</p>
          {state === "ok" ? (
            <>
              <div
                className="mx-auto mt-5 h-60 w-60 rounded-3xl bg-white p-3 shadow-xl shadow-black/40 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
                aria-label="QR"
              />
              <p className="mt-4 text-sm leading-snug text-white/70">{music ? t("qrpill.musicHint") : t("qrpill.photosHint")}</p>
              <p className="mt-2 break-all font-mono text-[11px] text-white/35">{address}</p>
            </>
          ) : (
            <p className="mt-6 text-sm text-white/70">
              {state === "loading"
                ? "…"
                : state === "away"
                  ? t("settings.screensaver.folder.phoneAway")
                  : t("settings.screensaver.folder.phoneError")}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
