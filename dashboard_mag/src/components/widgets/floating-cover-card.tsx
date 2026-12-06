"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import { snapToGrid, floatingPositionFromElement } from "@/lib/floating-card-grid";
import { useTranslation } from "@/hooks/use-translation";
import {
  clampCoverCardHeight,
  clampCoverCardWidth,
  coverCardDefaultSize,
  resizeCoverCardFromBottomRight,
} from "@/lib/cover-card";
import { CoverCardWidget } from "./cover-card-widget";
import { px, vh, vw } from "@/lib/stage-runtime";

const STORAGE_KEY_PREFIX = "dashboard.floatingCoverCardPosition.";
const DEFAULT_OFFSET = 24;
const BAR_HEIGHT = 80;

type Position = { left: number; bottom: number };

function storageKey(scope: string | undefined, widgetId: string): string {
  return scope ? `${STORAGE_KEY_PREFIX}${scope}.${widgetId}` : `${STORAGE_KEY_PREFIX}${widgetId}`;
}

function loadPosition(scope: string | undefined, widgetId: string): Position | null {
  if (typeof window === "undefined") return null;
  try {
    const s = localStorage.getItem(storageKey(scope, widgetId));
    if (!s) return null;
    const p = JSON.parse(s) as Position & { top?: number };
    if (typeof p?.left === "number" && typeof p?.bottom === "number") return { left: p.left, bottom: p.bottom };
    if (typeof p?.left === "number" && typeof p?.top === "number") {
      return { left: p.left, bottom: vh() - p.top - BAR_HEIGHT };
    }
  } catch {
    // ignore
  }
  return null;
}

function savePosition(scope: string | undefined, widgetId: string, p: Position) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(scope, widgetId), JSON.stringify(p));
  } catch {
    // ignore
  }
}

function defaultPosition(widgetIndex: number, width: number, height: number): Position {
  if (typeof window === "undefined") return { left: DEFAULT_OFFSET, bottom: DEFAULT_OFFSET };
  const maxLeft = vw() - width;
  const maxBottom = vh() - height;
  const gap = 16;
  const left = Math.min(maxLeft, DEFAULT_OFFSET + widgetIndex * (width + gap));
  return { left, bottom: Math.max(DEFAULT_OFFSET, maxBottom / 2) };
}

export type CoverCardWidgetItem = {
  id: string;
  title: string;
  entity_id: string;
  icon?: string;
  card_layout?: "horizontal" | "square" | "controls";
  tap_action?: "toggle" | "more_info";
  show_status?: boolean;
  width?: number;
  height?: number;
};

const LONG_PRESS_MS = 500;

export function FloatingCoverCard({
  widget,
  widgetIndex = 0,
  editMode = false,
  storageScope,
  onRemove,
  onEdit,
  onEnterEditMode,
  onResize,
}: {
  widget: CoverCardWidgetItem;
  widgetIndex?: number;
  editMode?: boolean;
  storageScope?: string;
  onRemove?: () => void;
  onEdit?: () => void;
  onEnterEditMode?: () => void;
  onResize?: (size: { width: number; height: number }) => void;
}) {
  const { t } = useTranslation();
  const [position, setPosition] = useState<Position>(() => loadPosition(storageScope, widget.id) ?? { left: 0, bottom: DEFAULT_OFFSET });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, left: 0, bottom: 0 });
  const isPointerDownOnCard = useRef(false);
  const initialized = useRef(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const defaults = coverCardDefaultSize(widget.card_layout);
  const savedWidth = clampCoverCardWidth(widget.width ?? defaults.width);
  const savedHeight = clampCoverCardHeight(widget.height ?? defaults.height);
  // Dimensione mostrata mentre si trascina l'angolo (prima del salvataggio).
  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const resizeStart = useRef({ x: 0, y: 0, width: 0, height: 0, left: 0, bottom: 0 });
  const cardWidth = liveSize?.width ?? savedWidth;
  const cardHeight = liveSize?.height ?? savedHeight;
  const totalWidth = cardWidth;
  const isSquare = widget.card_layout === "square";

  useEffect(() => {
    if (!liveSize || isResizing) return;
    if (savedWidth === liveSize.width && savedHeight === liveSize.height) setLiveSize(null);
  }, [savedWidth, savedHeight, liveSize, isResizing]);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current != null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const startLongPress = useCallback(
    (e: React.PointerEvent) => {
      if (editMode || !onEnterEditMode) return;
      const target = e.target as HTMLElement;
      if (target?.closest?.("[data-no-drag]")) return;
      clearLongPress();
      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null;
        onEnterEditMode?.();
        onEdit?.();
      }, LONG_PRESS_MS);
    },
    [editMode, onEnterEditMode, onEdit, clearLongPress]
  );

  const endLongPress = useCallback(
    (_e: React.PointerEvent) => {
      clearLongPress();
    },
    [clearLongPress]
  );

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const maxLeft = typeof window !== "undefined" ? vw() - totalWidth : 400;
    const maxBottom = typeof window !== "undefined" ? vh() - cardHeight : 400;
    const bounds = { maxLeft, maxBottom };
    const saved = loadPosition(storageScope, widget.id);
    if (saved) {
      setPosition(snapToGrid(saved, bounds));
      return;
    }
    const p = snapToGrid(defaultPosition(widgetIndex, totalWidth, cardHeight), bounds);
    setPosition(p);
    savePosition(storageScope, widget.id, p);
  }, [totalWidth, cardHeight, widget.id, widgetIndex, storageScope]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const maxLeft = vw() - totalWidth;
    const maxBottom = vh() - cardHeight;
    setPosition((p) => snapToGrid(p, { maxLeft, maxBottom }));
  }, [totalWidth, cardHeight]);

  const DRAG_THRESHOLD_PX = 6;

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!editMode) return;
      // Keep the ⋮ options button clickable; the rest of the card is the drag surface.
      if ((e.target as HTMLElement)?.closest?.("[data-no-drag]")) return;
      e.preventDefault();
      e.stopPropagation();
      isPointerDownOnCard.current = true;
      const measured = floatingPositionFromElement(e.currentTarget as HTMLElement);
      dragStart.current = {
        x: px(e.clientX),
        y: px(e.clientY),
        left: measured.left,
        bottom: measured.bottom,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [position, editMode]
  );

  const maxLeft = typeof window !== "undefined" ? vw() - totalWidth : 400;

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isPointerDownOnCard.current) return;
      if (!isDragging) {
        const dx = px(e.clientX) - dragStart.current.x;
        const dy = px(e.clientY) - dragStart.current.y;
        if (Math.abs(dx) > DRAG_THRESHOLD_PX || Math.abs(dy) > DRAG_THRESHOLD_PX) {
          e.preventDefault();
          setIsDragging(true);
        } else return;
      }
      const dx = px(e.clientX) - dragStart.current.x;
      const dy = px(e.clientY) - dragStart.current.y;
      const maxBottom = typeof window !== "undefined" ? vh() - cardHeight : 400;
      const raw = {
        left: Math.max(0, Math.min(dragStart.current.left + dx, maxLeft)),
        bottom: Math.max(0, Math.min(dragStart.current.bottom - dy, maxBottom)),
      };
      setPosition(snapToGrid(raw, { maxLeft, maxBottom }));
    },
    [isDragging, maxLeft, cardHeight]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      isPointerDownOnCard.current = false;
      if (isDragging) {
        e.preventDefault();
        setIsDragging(false);
        const dx = px(e.clientX) - dragStart.current.x;
        const dy = px(e.clientY) - dragStart.current.y;
        const maxBottom = typeof window !== "undefined" ? vh() - cardHeight : 400;
        const raw = {
          left: Math.max(0, Math.min(dragStart.current.left + dx, maxLeft)),
          bottom: Math.max(0, Math.min(dragStart.current.bottom - dy, maxBottom)),
        };
        const next = snapToGrid(raw, { maxLeft, maxBottom });
        setPosition(next);
        savePosition(storageScope, widget.id, next);
      }
      (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    },
    [isDragging, maxLeft, widget.id, storageScope, cardHeight]
  );

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!editMode) return;
      e.preventDefault();
      e.stopPropagation();
      setIsResizing(true);
      resizeStart.current = {
        x: px(e.clientX),
        y: px(e.clientY),
        width: cardWidth,
        height: cardHeight,
        left: position.left,
        bottom: position.bottom,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    [editMode, cardWidth, cardHeight, position]
  );

  const applyResize = useCallback((clientX: number, clientY: number) => {
    const start = resizeStart.current;
    const next = resizeCoverCardFromBottomRight({
      startWidth: start.width,
      startHeight: start.height,
      startLeft: start.left,
      startBottom: start.bottom,
      dx: clientX - start.x,
      dy: clientY - start.y,
      viewportWidth: typeof window !== "undefined" ? vw() : 1200,
      viewportHeight: typeof window !== "undefined" ? vh() : 800,
    });
    setLiveSize({ width: next.width, height: next.height });
    setPosition({ left: next.left, bottom: next.bottom });
    return next;
  }, []);

  const handleResizePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isResizing) return;
      applyResize(px(e.clientX), px(e.clientY));
    },
    [isResizing, applyResize]
  );

  const handleResizePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (isResizing) {
        const next = applyResize(px(e.clientX), px(e.clientY));
        setIsResizing(false);
        savePosition(storageScope, widget.id, { left: next.left, bottom: next.bottom });
        onResize?.({ width: next.width, height: next.height });
        if (!onResize) setLiveSize(null);
      }
      (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    },
    [isResizing, applyResize, storageScope, widget.id, onResize]
  );

  return (
    <div
      data-card-type="cover_card"
      data-widget-id={widget.id}
      className={cn(
        "card-plot-in fixed z-30 transition-transform duration-200",
        isSquare ? "rounded-[28px]" : "rounded-[24px]",
        !editMode && "origin-center active:scale-[0.97]",
        editMode && !isResizing && "cursor-grab touch-none active:cursor-grabbing",
        editMode && !isDragging && !isResizing && "animate-edit-wiggle"
      )}
      style={{
        left: position.left,
        bottom: position.bottom,
        width: totalWidth,
        height: cardHeight,
        ...(!editMode && onEnterEditMode ? { touchAction: "none" } : {}),
      }}
      {...(!editMode &&
        onEnterEditMode && {
          onPointerDown: startLongPress,
          onPointerUp: endLongPress,
          onPointerLeave: endLongPress,
          onPointerCancel: endLongPress,
        })}
      {...(editMode && {
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerUp,
      })}
    >
      <CoverCardWidget
        title={widget.title}
        entity_id={widget.entity_id}
        icon={widget.icon}
        card_layout={widget.card_layout ?? "horizontal"}
        tap_action={widget.tap_action ?? "toggle"}
        show_status={widget.show_status}
        size="md"
        editMode={editMode}
        className="h-full w-full"
        onMoreClick={editMode ? onEdit : undefined}
      />
      {editMode ? (
        <button
          type="button"
          data-no-drag
          aria-label={t("tile.resize")}
          className="absolute -bottom-0.5 -right-0.5 z-30 flex h-6 w-6 cursor-nwse-resize touch-none items-center justify-center rounded-md bg-white/70 shadow-sm ring-1 ring-black/[0.08] backdrop-blur-sm dark:bg-zinc-800/75 dark:ring-white/15"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerUp}
        >
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-gray-500/80 dark:text-white/55" aria-hidden>
            <path
              d="M3.5 10.5h7M10.5 3.5v7M6 10.5h4.5M10.5 6v4.5"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.6"
            />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
