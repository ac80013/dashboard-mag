"use client";

import { CARD_ICONS } from "./card-icons";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Blinds, ChevronUp, ChevronDown, Square, MoreVertical } from "lucide-react";
import type { CoverCardProps } from "./widget-types";
import { cn } from "@/lib/utils";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useTranslation } from "@/hooks/use-translation";
import { playUiClick } from "@/lib/ui-click";

// Bitmask di Home Assistant (CoverEntityFeature).
const FEATURE_OPEN = 1;
const FEATURE_CLOSE = 2;
const FEATURE_SET_POSITION = 4;
const FEATURE_STOP = 8;

/**
 * Card tapparella: stesso aspetto della card luci (barra, riquadro) più la forma "con tasti",
 * che mostra sulla card la posizione e i tasti Su / Stop / Giù.
 */
export function CoverCardWidget({
  title,
  entity_id,
  icon: iconName,
  size = "md",
  card_layout = "horizontal",
  tap_action = "toggle",
  show_status = false,
  className,
  onMoreClick,
  editMode = false,
}: CoverCardProps & { className?: string; onMoreClick?: () => void; editMode?: boolean }) {
  const { t } = useTranslation();
  const entity = useEntityStateStore((s) => s.getState(entity_id));
  const setStates = useEntityStateStore((s) => s.setStates);
  const [modalOpen, setModalOpen] = useState(false);
  const pendingRef = useRef(false);

  // Slider della posizione (0 = chiusa, 100 = aperta)
  const [sliderPosition, setSliderPosition] = useState(0);
  const positionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPositionRef = useRef<number | null>(null);

  // ── Attributi dell'entità ──────────────────────────────────────────────────
  const state = (entity?.state as string | undefined) ?? "unknown";
  const attrs = (entity?.attributes ?? {}) as { current_position?: number | null; supported_features?: number };
  const features = attrs.supported_features;
  const has = (flag: number) => features == null || (features & flag) !== 0;
  const unavailable = state === "unavailable" || state === "unknown";
  const moving = state === "opening" || state === "closing";
  const currentPosition =
    typeof attrs.current_position === "number" ? attrs.current_position : state === "closed" ? 0 : 100;
  const supportsPosition = typeof attrs.current_position === "number" || (features != null && (features & FEATURE_SET_POSITION) !== 0);
  const isOpen = !unavailable && (state === "open" || state === "opening" || (state === "closing" && currentPosition > 0) || (state !== "closed" && currentPosition > 0));

  useEffect(() => {
    setSliderPosition(Math.round(currentPosition));
  }, [currentPosition]);

  useEffect(
    () => () => {
      if (positionDebounceRef.current) clearTimeout(positionDebounceRef.current);
    },
    []
  );

  async function refreshStates() {
    try {
      const data = await fetch("/api/ha/state").then((r) => r.json());
      if (Array.isArray(data)) setStates(data);
    } catch {
      // ignore
    }
  }

  // Mentre la tapparella si muove, aggiorna lo stato ogni 1,5 secondi.
  useEffect(() => {
    if (!moving) return;
    const id = setInterval(() => void refreshStates(), 1500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving]);

  // ── Servizio HA ────────────────────────────────────────────────────────────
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

  // ── Gestori ────────────────────────────────────────────────────────────────
  /** Alterna: se si muove ferma, se è chiusa apre, altrimenti chiude. */
  function handleToggle() {
    if (pendingRef.current || unavailable) return;
    pendingRef.current = true;
    playUiClick();
    const service = moving ? "stop_cover" : isOpen ? "close_cover" : "open_cover";
    callCover(service)
      .catch(() => undefined)
      .finally(() => {
        pendingRef.current = false;
      });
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

  // ── Testi mostrati ─────────────────────────────────────────────────────────
  const displayName = title || t("cardType.cover_card");
  let statusText: string;
  if (unavailable) statusText = t("cover.state.unavailable");
  else if (state === "opening") statusText = t("cover.state.opening");
  else if (state === "closing") statusText = t("cover.state.closing");
  else if (supportsPosition && currentPosition > 0 && currentPosition < 100) statusText = t("cover.openPercent").replace("{n}", String(Math.round(currentPosition)));
  else if (isOpen) statusText = t("cover.state.open");
  else statusText = t("cover.state.closed");

  const accentCss = "rgb(255, 212, 29)";
  const badgeGlow = isOpen
    ? {
        backgroundColor: accentCss,
        boxShadow: "0 4px 16px rgba(255, 212, 29, 0.42), inset 0 1px 0 rgba(255,255,255,0.45)",
      }
    : undefined;

  const isSquare = card_layout === "square";
  const isControls = card_layout === "controls";
  const moreInfo = tap_action === "more_info";

  const CoverIcon = (iconName && CARD_ICONS[iconName]) || Blinds;
  const iconBadge = (
    <div
      className={cn(
        "flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200",
        isOpen ? "text-white" : "bg-black/10 text-gray-500 shadow-inner dark:bg-white/15 dark:text-white/50",
        moving && "animate-pulse"
      )}
      style={badgeGlow}
      aria-hidden
    >
      <CoverIcon className="h-[22px] w-[22px] shrink-0" strokeWidth={isOpen ? 1.75 : 1.6} aria-hidden />
    </div>
  );

  const titleBlock = (
    <div className={cn("flex min-w-0 flex-col items-start text-left", !isSquare && "justify-center")}>
      <p className={cn("text-[13px] font-semibold leading-tight tracking-[-0.01em] text-inherit", isSquare ? "line-clamp-2" : "truncate")}>
        {displayName}
      </p>
      {show_status ? (
        <p className="mt-0.5 truncate text-[12px] font-medium leading-none text-gray-500 dark:text-white/50">{statusText}</p>
      ) : null}
    </div>
  );

  const moreButton = onMoreClick ? (
    <button
      type="button"
      data-no-drag
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onMoreClick();
      }}
      className="tile-kebab-hit shrink-0 rounded-full p-1 text-gray-500 opacity-70 transition-colors hover:bg-black/5 hover:opacity-100 dark:text-white/80 dark:hover:bg-white/10"
      aria-label={t("cover.options")}
    >
      <MoreVertical className="h-4 w-4" aria-hidden />
    </button>
  ) : null;

  const iconControl = editMode ? (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center">{iconBadge}</div>
  ) : (
    <button
      type="button"
      onClick={handleToggle}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:scale-95"
      aria-label={moving ? t("cover.stop") : isOpen ? t("cover.down") : t("cover.up")}
    >
      {iconBadge}
    </button>
  );

  // Un tocco sul nome fa l'azione scelta: alterna apri/chiudi oppure apre i controlli.
  const titleControl = editMode ? (
    <div className={cn("min-w-0", isSquare ? "flex min-h-0 flex-1 flex-col justify-end" : "flex flex-1 items-center")}>{titleBlock}</div>
  ) : (
    <button
      type="button"
      onClick={moreInfo ? () => setModalOpen(true) : handleToggle}
      className={cn(
        "min-w-0 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2",
        isSquare ? "flex min-h-0 flex-1 flex-col justify-end" : "-mx-1 flex flex-1 items-center px-1 py-0.5"
      )}
      aria-label={moreInfo ? t("cover.control") : moving ? t("cover.stop") : isOpen ? t("cover.down") : t("cover.up")}
    >
      {titleBlock}
    </button>
  );

  const modalButton =
    "flex h-14 w-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95 disabled:opacity-40";
  const inlineButton =
    "inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-black/[0.08] py-2 text-[13px] font-semibold transition-colors hover:bg-black/[0.14] active:scale-95 disabled:opacity-40 dark:bg-white/15 dark:hover:bg-white/25";

  const controlsBlock = (
    <div className={cn("flex flex-col gap-2", editMode && "pointer-events-none")}>
      {supportsPosition && has(FEATURE_SET_POSITION) ? (
        <div className="flex items-center gap-2.5" data-no-drag>
          <input
            type="range"
            min={0}
            max={100}
            value={sliderPosition}
            disabled={unavailable}
            data-no-drag
            onChange={(e) => handlePositionChange(Number(e.target.value))}
            onPointerUp={flushPosition}
            onPointerLeave={flushPosition}
            className="h-1.5 w-full flex-1 cursor-pointer accent-amber-400 disabled:opacity-40"
            aria-label={t("cover.position")}
          />
          <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums opacity-70">{sliderPosition}%</span>
        </div>
      ) : null}
      <div className="flex gap-2" data-no-drag>
        {has(FEATURE_OPEN) && (
          <button type="button" data-no-drag disabled={unavailable} onClick={() => run("open_cover")} className={inlineButton} aria-label={t("cover.up")}>
            <ChevronUp className="h-4 w-4" aria-hidden />
            {t("cover.up")}
          </button>
        )}
        {has(FEATURE_STOP) && (
          <button type="button" data-no-drag disabled={unavailable} onClick={() => run("stop_cover")} className={inlineButton} aria-label={t("cover.stop")}>
            <Square className="h-3.5 w-3.5" aria-hidden />
            {t("cover.stop")}
          </button>
        )}
        {has(FEATURE_CLOSE) && (
          <button type="button" data-no-drag disabled={unavailable} onClick={() => run("close_cover")} className={inlineButton} aria-label={t("cover.down")}>
            <ChevronDown className="h-4 w-4" aria-hidden />
            {t("cover.down")}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "relative flex w-full overflow-hidden transition-[background-color,border-color,box-shadow,color] duration-200",
        isSquare
          ? cn(
              "aspect-square flex-col justify-between rounded-[28px] p-3.5",
              size === "sm" && "min-h-[8.25rem]",
              size === "md" && "min-h-[10rem]",
              size === "lg" && "min-h-[11.75rem]"
            )
          : isControls
            ? "flex-col justify-between gap-2 rounded-[24px] p-3.5"
            : cn(
                "items-center rounded-[24px]",
                size === "sm" && "gap-3 px-3 py-2.5",
                size === "md" && "gap-3.5 px-3.5 py-3",
                size === "lg" && "gap-4 px-4 py-3.5"
              ),
        // Sfondo sempre uguale alle altre card (vetro grigio trasparente): lo stato si vede dall'icona gialla.
        "card-tile-off border border-black/5 bg-black/[0.07] text-gray-800 shadow-[0_8px_24px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl dark:border-white/10 dark:bg-white/10 dark:text-white/90 dark:shadow-[0_8px_28px_rgba(0,0,0,0.28)]",
        !editMode && "select-none",
        className
      )}
    >
      {isSquare ? (
        <>
          <div className="flex items-start justify-between gap-2">
            {iconControl}
            {moreButton}
          </div>
          {titleControl}
        </>
      ) : isControls ? (
        <>
          <div className="flex items-center gap-3.5">
            {iconControl}
            {titleControl}
            {moreButton}
          </div>
          {controlsBlock}
        </>
      ) : (
        <>
          {iconControl}
          {titleControl}
          {moreButton}
        </>
      )}

      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" data-no-drag>
            <button
              type="button"
              className="absolute inset-0 z-[100] cursor-pointer bg-black/40 backdrop-blur-md dark:bg-black/50"
              aria-label={t("cover.closeModal")}
              onClick={() => setModalOpen(false)}
            />
            <div className="relative z-[101] flex w-full max-w-sm flex-col items-center gap-5 p-5 text-center" onClick={(e) => e.stopPropagation()}>
              <div>
                <h3 className="text-[22px] font-semibold tracking-tight text-white">{displayName}</h3>
                <p className="mt-1 text-sm text-white/60">{supportsPosition ? `${sliderPosition}% · ${statusText}` : statusText}</p>
              </div>

              {supportsPosition && has(FEATURE_SET_POSITION) && (
                <div className="relative flex h-72 w-36 flex-col items-center">
                  <div
                    className="absolute left-1/2 top-0 flex h-72 w-24 -translate-x-1/2 flex-col justify-end overflow-hidden rounded-[48px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12),0_12px_40px_rgba(0,0,0,0.35)]"
                    style={{ background: "rgba(40,40,44,0.82)" }}
                  >
                    <div
                      className="min-h-0 w-full rounded-b-[48px] transition-[height] duration-150 ease-out"
                      style={{ height: `${sliderPosition}%`, backgroundColor: accentCss }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderPosition}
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
                {has(FEATURE_OPEN) && (
                  <button type="button" disabled={unavailable} onClick={() => run("open_cover")} className={modalButton}>
                    <ChevronUp className="h-5 w-5" aria-hidden />
                    {t("cover.up")}
                  </button>
                )}
                {has(FEATURE_STOP) && (
                  <button type="button" disabled={unavailable} onClick={() => run("stop_cover")} className={modalButton}>
                    <Square className="h-4 w-4" aria-hidden />
                    {t("cover.stop")}
                  </button>
                )}
                {has(FEATURE_CLOSE) && (
                  <button type="button" disabled={unavailable} onClick={() => run("close_cover")} className={modalButton}>
                    <ChevronDown className="h-5 w-5" aria-hidden />
                    {t("cover.down")}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
