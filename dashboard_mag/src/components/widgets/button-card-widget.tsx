"use client";

import { CARD_ICONS } from "./card-icons";
import { useState, useRef, useEffect } from "react";
import { Play, MousePointerClick, Sparkles, MoreVertical } from "lucide-react";
import type { ButtonCardProps } from "./widget-types";
import { cn } from "@/lib/utils";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useTranslation } from "@/hooks/use-translation";
import { playUiClick } from "@/lib/ui-click";
import { buttonCardDomain, buttonCardService } from "@/lib/button-card";

/** Card pulsante: stesso aspetto della card luci. Un tocco esegue lo script, il pulsante o la scena. */
export function ButtonCardWidget({
  title,
  entity_id,
  icon: iconName,
  size = "md",
  card_layout = "horizontal",
  show_status = false,
  className,
  onMoreClick,
  editMode = false,
}: ButtonCardProps & { className?: string; onMoreClick?: () => void; editMode?: boolean }) {
  const { t } = useTranslation();
  const entity = useEntityStateStore((s) => s.getState(entity_id));
  const setStates = useEntityStateStore((s) => s.setStates);
  const [fired, setFired] = useState(false);
  const pendingRef = useRef(false);
  const firedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const domain = buttonCardDomain(entity_id);
  const state = (entity?.state as string | undefined) ?? "unknown";
  const unavailable = state === "unavailable";
  // Uno script è "on" mentre è in esecuzione.
  const running = domain === "script" && state === "on";
  const active = running || fired;

  useEffect(
    () => () => {
      if (firedTimerRef.current) clearTimeout(firedTimerRef.current);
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

  async function handlePress() {
    if (pendingRef.current || unavailable) return;
    const svc = buttonCardService(entity_id);
    if (!svc) return;
    pendingRef.current = true;
    playUiClick();
    try {
      const res = await fetch("/api/ha/call-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity_id, domain: svc.domain, service: svc.service }),
      });
      if (res.ok) {
        setFired(true);
        if (firedTimerRef.current) clearTimeout(firedTimerRef.current);
        firedTimerRef.current = setTimeout(() => setFired(false), 1500);
        setTimeout(() => void refreshStates(), 700);
      }
    } catch {
      // ignore
    } finally {
      pendingRef.current = false;
    }
  }

  const displayName = title || t("cardType.button_card");
  let statusText: string;
  if (unavailable) statusText = t("button.state.unavailable");
  else if (running) statusText = t("button.state.running");
  else if (fired) statusText = t("button.state.done");
  else if (domain === "scene") statusText = t("button.kind.scene");
  else if (domain === "script") statusText = t("button.kind.script");
  else statusText = t("button.kind.button");

  const accentCss = "rgb(255, 212, 29)";
  const badgeGlow = active
    ? {
        backgroundColor: accentCss,
        boxShadow: "0 4px 16px rgba(255, 212, 29, 0.42), inset 0 1px 0 rgba(255,255,255,0.45)",
      }
    : undefined;

  const isSquare = card_layout === "square";
  const DefaultIcon = domain === "scene" ? Sparkles : domain === "script" ? Play : MousePointerClick;
  const Icon = (iconName && CARD_ICONS[iconName]) || DefaultIcon;

  const iconBadge = (
    <div
      className={cn(
        "flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200",
        active ? "text-white" : "bg-black/10 text-gray-500 shadow-inner dark:bg-white/15 dark:text-white/50",
        running && "animate-pulse"
      )}
      style={badgeGlow}
      aria-hidden
    >
      <Icon className="h-[22px] w-[22px] shrink-0" strokeWidth={active ? 1.75 : 1.6} aria-hidden />
    </div>
  );

  const titleBlock = (
    <div className={cn("flex min-w-0 flex-col items-start text-left", !isSquare && "justify-center")}>
      <p className={cn("text-[13px] font-semibold leading-tight tracking-[-0.01em] text-inherit", isSquare ? "line-clamp-2" : "truncate")}>
        {displayName}
      </p>
      {show_status ? (
        <p className={cn("mt-0.5 truncate text-[12px] font-medium leading-none", active ? "text-gray-500" : "text-gray-500 dark:text-white/50")}>
          {statusText}
        </p>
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
      className={cn(
        "tile-kebab-hit shrink-0 rounded-full p-1 opacity-70 transition-colors",
        active ? "text-gray-600 hover:bg-black/5 hover:opacity-100" : "text-gray-500 hover:bg-black/5 hover:opacity-100 dark:text-white/80 dark:hover:bg-white/10"
      )}
      aria-label={t("button.options")}
    >
      <MoreVertical className="h-4 w-4" aria-hidden />
    </button>
  ) : null;

  const iconControl = editMode ? (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center">{iconBadge}</div>
  ) : (
    <button
      type="button"
      onClick={() => void handlePress()}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:scale-95"
      aria-label={t("button.run")}
    >
      {iconBadge}
    </button>
  );

  const titleControl = editMode ? (
    <div className={cn("min-w-0", isSquare ? "flex min-h-0 flex-1 flex-col justify-end" : "flex flex-1 items-center")}>{titleBlock}</div>
  ) : (
    <button
      type="button"
      onClick={() => void handlePress()}
      className={cn(
        "min-w-0 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2",
        isSquare ? "flex min-h-0 flex-1 flex-col justify-end" : "-mx-1 flex flex-1 items-center px-1 py-0.5"
      )}
      aria-label={t("button.run")}
    >
      {titleBlock}
    </button>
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
          : cn(
              "items-center rounded-[24px]",
              size === "sm" && "gap-3 px-3 py-2.5",
              size === "md" && "gap-3.5 px-3.5 py-3",
              size === "lg" && "gap-4 px-4 py-3.5"
            ),
        active
          ? "border border-white/80 bg-white text-gray-900 shadow-[0_8px_28px_rgba(0,0,0,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] dark:border-white/50 dark:bg-[#f3f3f5] dark:text-gray-900"
          : "card-tile-off border border-black/5 bg-black/[0.07] text-gray-800 shadow-[0_8px_24px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl dark:border-white/10 dark:bg-white/10 dark:text-white/90 dark:shadow-[0_8px_28px_rgba(0,0,0,0.28)]",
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
      ) : (
        <>
          {iconControl}
          {titleControl}
          {moreButton}
        </>
      )}
    </div>
  );
}
