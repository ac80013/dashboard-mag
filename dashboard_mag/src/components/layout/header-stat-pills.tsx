"use client";

import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";
import { StatPillCardWidget } from "@/components/widgets/stat-pill-card-widget";
import type { SensorCondition } from "@/components/widgets/widget-types";
import type { WidgetConfig } from "@/stores/onboarding-store";
import { FOCUS_RING_BRAND, anchorFromElement, usePopoverDismiss, type TileMenuAnchor } from "./tile-menu";

const chipFocusClass = cn("outline-none", FOCUS_RING_BRAND);
/** Space kept between the "+N" list and the viewport bottom; the list scrolls inside it. */
const OVERFLOW_BOTTOM_MARGIN = 16;

function PinnedPill({
  widget,
  editMode,
  onOpenMenu,
  className,
}: {
  widget: WidgetConfig;
  editMode: boolean;
  onOpenMenu: (widgetId: string, anchor: TileMenuAnchor) => void;
  className?: string;
}) {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const open = () => {
    if (slotRef.current) onOpenMenu(widget.id, anchorFromElement(slotRef.current));
  };
  return (
    // 44 px tall hit area; the parent row is 0 px tall so the header height does not change.
    // The slot is not a button: the pill's own ⋮ is the keyboard control, and a tap on the rest
    // of the pill is a pointer shortcut. That keeps a <button> from nesting inside role="button".
    <div
      ref={slotRef}
      data-header-statpill-id={widget.id}
      className={cn("flex h-11 shrink-0 items-center", editMode && "cursor-pointer", className)}
      onClick={editMode ? open : undefined}
    >
      <div className={cn(editMode && "animate-edit-wiggle")}>
        <StatPillCardWidget
          title={widget.title ?? "Stat"}
          entity_id={widget.entity_id}
          label={widget.label}
          icon={widget.icon}
          color={(widget.color as "amber" | "purple" | "emerald" | "red") ?? "amber"}
          conditions={widget.conditions as SensorCondition[] | undefined}
          size={(widget.size as "sm" | "md" | "lg") ?? "md"}
          action={widget.action}
          className={editMode ? "pr-4" : undefined}
          onMoreClick={editMode ? open : undefined}
        />
      </div>
    </div>
  );
}

function OverflowList({
  anchor,
  pills,
  editMode,
  onOpenMenu,
  onClose,
}: {
  anchor: TileMenuAnchor;
  pills: WidgetConfig[];
  editMode: boolean;
  onOpenMenu: (widgetId: string, anchor: TileMenuAnchor) => void;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  usePopoverDismiss(listRef, onClose);
  if (typeof document === "undefined") return null;
  const top = anchor.bottom + 8;
  return createPortal(
    <div
      ref={listRef}
      className="fixed z-[300] flex max-w-[calc(100vw-1rem)] flex-col items-end gap-1 overflow-y-auto overscroll-contain rounded-2xl border border-[rgba(17,24,39,0.08)] bg-white/95 p-2 shadow-[0_12px_32px_rgba(15,10,40,0.18)] backdrop-blur-xl dark:border-white/10 dark:bg-[#1b1a21] dark:shadow-[0_12px_32px_rgba(0,0,0,0.55)] dark:backdrop-blur-none"
      style={{
        top,
        right: Math.max(8, window.innerWidth - anchor.right),
        maxHeight: Math.max(60, window.innerHeight - top - OVERFLOW_BOTTOM_MARGIN),
      }}
    >
      {pills.map((w) => (
        <PinnedPill
          key={w.id}
          widget={w}
          editMode={editMode}
          onOpenMenu={(id, a) => {
            onClose();
            onOpenMenu(id, a);
          }}
          className="px-2"
        />
      ))}
    </div>,
    document.body
  );
}

/** In orizzontale ne stanno in fila fino a questo numero; le altre vanno nella lista «+N». */
const LANDSCAPE_INLINE = 4;

/**
 * Stat pills pinned to the top bar. Landscape: the first four in a row, the others behind a "+N" chip.
 * Portrait: the first pill plus a "+N" chip that lists the others.
 */
export function HeaderStatPills({
  pills,
  editMode,
  onOpenMenu,
}: {
  pills: WidgetConfig[];
  editMode: boolean;
  onOpenMenu: (widgetId: string, anchor: TileMenuAnchor) => void;
}) {
  const { t } = useTranslation();
  const [overflow, setOverflow] = useState<{ anchor: TileMenuAnchor; kind: "portrait" | "landscape" } | null>(null);
  const closeOverflow = useCallback(() => setOverflow(null), []);
  if (pills.length === 0) return null;
  const restPortrait = pills.slice(1);
  const restLandscape = pills.slice(LANDSCAPE_INLINE);
  const chipClass = cn(
    "h-11 min-w-11 shrink-0 items-center justify-center rounded-full border px-2 text-sm font-semibold tabular-nums",
    "border-[rgba(17,24,39,0.12)] bg-white/90 text-gray-800 dark:border-white/15 dark:bg-[#1b1a21] dark:text-gray-100",
    chipFocusClass
  );
  const chip = (kind: "portrait" | "landscape", count: number, visibility: string) => (
    <button
      type="button"
      onClick={(e) => {
        const anchor = anchorFromElement(e.currentTarget);
        setOverflow((cur) => (cur ? null : { anchor, kind }));
      }}
      aria-haspopup="menu"
      aria-expanded={overflow?.kind === kind}
      aria-label={t("tileMenu.moreInTopbar").replace("{n}", String(count))}
      className={cn(chipClass, visibility)}
    >
      +{count}
    </button>
  );

  return (
    <div data-header-stat-pills className="flex h-0 shrink-0 items-center gap-3">
      {pills.map((w, i) => (
        <PinnedPill
          key={w.id}
          widget={w}
          editMode={editMode}
          onOpenMenu={onOpenMenu}
          className={cn(i > 0 && "portrait:hidden", i >= LANDSCAPE_INLINE && "hidden")}
        />
      ))}
      {restPortrait.length > 0 ? chip("portrait", restPortrait.length, "hidden portrait:flex") : null}
      {restLandscape.length > 0 ? chip("landscape", restLandscape.length, "flex portrait:hidden") : null}
      {overflow && (
        <OverflowList
          anchor={overflow.anchor}
          pills={overflow.kind === "portrait" ? restPortrait : restLandscape}
          editMode={editMode}
          onOpenMenu={onOpenMenu}
          onClose={closeOverflow}
        />
      )}
    </div>
  );
}
