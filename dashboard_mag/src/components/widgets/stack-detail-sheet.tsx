"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";

/**
 * Scheda a scorrimento dal basso (stesso stile di quella del meteo) per i dettagli
 * delle card nella stack. Sta nel body: tocco fuori, freccia o Esc la chiudono.
 */
export function StackDetailSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="pointer-events-auto fixed inset-0 z-[120]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-no-page-swipe
      data-stack-detail-sheet
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/35 backdrop-blur-[2px] dark:bg-black/50"
        aria-label={t("stackSheet.close")}
        onClick={onClose}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
        <div className="animate-music-bar-in pointer-events-auto flex w-full max-w-[min(36rem,calc(100vw-1.5rem))] max-h-[min(92dvh,760px)] flex-col overflow-hidden rounded-[1.75rem] bg-white text-[#1B2437] shadow-[0_-18px_60px_rgba(15,23,42,0.28)] dark:bg-black dark:text-white dark:shadow-[0_-18px_60px_rgba(0,0,0,0.55)]">
          <div className="flex shrink-0 justify-center pb-1 pt-3">
            <span className="h-1.5 w-12 rounded-full bg-gray-300 dark:bg-white/25" aria-hidden />
          </div>
          <div className="relative flex shrink-0 items-center justify-center px-5 pb-2">
            <button
              type="button"
              onClick={onClose}
              className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full text-gray-600 hover:bg-black/5 dark:text-white/80 dark:hover:bg-white/10"
              aria-label={t("stackSheet.close")}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="truncate px-12 text-[17px] font-semibold tracking-tight">{title}</h2>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-1">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
