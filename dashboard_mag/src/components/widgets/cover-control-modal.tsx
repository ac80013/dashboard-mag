"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Blinds, ChevronDown, ChevronUp, Square } from "lucide-react";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useTranslation } from "@/hooks/use-translation";
import { coverCapabilities, coverStatus, coverView } from "@/lib/cover-state";
import { playUiClick } from "@/lib/ui-click";

const ACCENT_CSS = "rgb(255, 212, 29)";

const MODAL_BUTTON =
  "flex h-14 w-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95 disabled:opacity-40";

/**
 * Il popup di controllo di una tapparella: posizione (slider verticale) e tasti Su / Stop / Giù.
 * Lo aprono la card «Tapparella» e il pulsante tapparella della tessera stanza.
 */
export function CoverControlModal({
  entity_id,
  title,
  onClose,
}: {
  entity_id: string;
  title?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const entity = useEntityStateStore((s) => s.getState(entity_id));
  const setStates = useEntityStateStore((s) => s.setStates);

  const view = coverView(entity);
  const caps = coverCapabilities(entity);
  const status = coverStatus(entity);

  // Slider della posizione (0 = chiusa, 100 = aperta)
  const [sliderPosition, setSliderPosition] = useState(Math.round(view.position));
  const positionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPositionRef = useRef<number | null>(null);

  useEffect(() => {
    setSliderPosition(Math.round(view.position));
  }, [view.position]);

  useEffect(
    () => () => {
      if (positionDebounceRef.current) clearTimeout(positionDebounceRef.current);
    },
    []
  );

  // Esc chiude il popup.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const refreshStates = useCallback(async () => {
    try {
      const data = await fetch("/api/ha/state").then((r) => r.json());
      if (Array.isArray(data)) setStates(data);
    } catch {
      // ignore
    }
  }, [setStates]);

  // Mentre la tapparella si muove, aggiorna lo stato ogni 1,5 secondi.
  useEffect(() => {
    if (!view.moving) return;
    const id = setInterval(() => void refreshStates(), 1500);
    return () => clearInterval(id);
  }, [view.moving, refreshStates]);

  async function callCover(service: string, serviceData?: Record<string, unknown>) {
    const res = await fetch("/api/ha/call-service", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity_id, domain: "cover", service, service_data: serviceData }),
    });
    if (!res.ok) throw new Error(`call-service failed: ${res.status}`);
    setTimeout(() => void refreshStates(), 700);
  }

  function run(service: string, serviceData?: Record<string, unknown>) {
    playUiClick();
    callCover(service, serviceData).catch(() => undefined);
  }

  function handlePositionChange(pct: number) {
    setSliderPosition(pct);
    lastPositionRef.current = pct;
    if (positionDebounceRef.current) clearTimeout(positionDebounceRef.current);
    positionDebounceRef.current = setTimeout(() => {
      void callCover("set_cover_position", { position: pct }).catch(() => undefined);
      positionDebounceRef.current = null;
      lastPositionRef.current = null;
    }, 250);
  }

  function flushPosition() {
    if (positionDebounceRef.current) {
      clearTimeout(positionDebounceRef.current);
      positionDebounceRef.current = null;
    }
    const toSend = lastPositionRef.current;
    if (toSend != null) {
      lastPositionRef.current = null;
      void callCover("set_cover_position", { position: toSend }).catch(() => undefined);
    }
  }

  if (typeof document === "undefined") return null;

  const displayName = title || t("cardType.cover_card");
  const statusText =
    status.key === "cover.openPercent"
      ? t(status.key).replace("{n}", String(status.percent ?? 0))
      : t(status.key);
  const showSlider = caps.supportsPosition && caps.canSetPosition;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" data-no-drag>
      <button
        type="button"
        className="absolute inset-0 z-[100] cursor-pointer bg-black/40 backdrop-blur-md dark:bg-black/50"
        aria-label={t("cover.closeModal")}
        onClick={onClose}
      />
      <div
        className="relative z-[101] flex w-full max-w-sm flex-col items-center gap-5 p-5 text-center"
        role="dialog"
        aria-label={displayName}
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="text-[22px] font-semibold tracking-tight text-white">{displayName}</h3>
          <p className="mt-1 text-sm text-white/60">
            {caps.supportsPosition ? `${sliderPosition}% · ${statusText}` : statusText}
          </p>
        </div>

        {showSlider && (
          <div className="relative flex h-72 w-36 flex-col items-center">
            <div
              className="absolute left-1/2 top-0 flex h-72 w-24 -translate-x-1/2 flex-col justify-end overflow-hidden rounded-[48px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12),0_12px_40px_rgba(0,0,0,0.35)]"
              style={{ background: "rgba(40,40,44,0.82)" }}
            >
              <div
                className="min-h-0 w-full rounded-b-[48px] transition-[height] duration-150 ease-out"
                style={{ height: `${sliderPosition}%`, backgroundColor: ACCENT_CSS }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPosition}
              disabled={view.unavailable}
              onChange={(e) => handlePositionChange(Number(e.target.value))}
              onInput={(e) => handlePositionChange(Number((e.target as HTMLInputElement).value))}
              onPointerUp={flushPosition}
              onPointerLeave={flushPosition}
              className="absolute left-1/2 top-1/2 h-24 w-72 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize opacity-0 [&::-webkit-slider-thumb]:cursor-ns-resize"
              style={{ transform: "translate(-50%, -50%) rotate(-90deg)" }}
              aria-label={t("cover.position")}
            />
            <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center justify-center">
              <Blinds className="h-6 w-6 text-white drop-shadow" strokeWidth={1.6} aria-hidden />
            </div>
          </div>
        )}

        <div className="flex items-center justify-center gap-3">
          {caps.canOpen && (
            <button type="button" disabled={view.unavailable} onClick={() => run("open_cover")} className={MODAL_BUTTON}>
              <ChevronUp className="h-5 w-5" aria-hidden />
              {t("cover.up")}
            </button>
          )}
          {caps.canStop && (
            <button type="button" disabled={view.unavailable} onClick={() => run("stop_cover")} className={MODAL_BUTTON}>
              <Square className="h-4 w-4" aria-hidden />
              {t("cover.stop")}
            </button>
          )}
          {caps.canClose && (
            <button type="button" disabled={view.unavailable} onClick={() => run("close_cover")} className={MODAL_BUTTON}>
              <ChevronDown className="h-5 w-5" aria-hidden />
              {t("cover.down")}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
