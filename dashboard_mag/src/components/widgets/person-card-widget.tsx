"use client";

import { CARD_ICONS } from "./card-icons";
import { useState, useEffect } from "react";
import { MoreVertical } from "lucide-react";
import type { PersonCardProps } from "./widget-types";
import { cn } from "@/lib/utils";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Card persona: mostra chi è a casa. Stesso aspetto delle altre card;
 * a casa = card chiara con pallino verde, fuori casa = card grigia.
 */
export function PersonCardWidget({
  title,
  entity_id,
  icon: iconName,
  size = "md",
  card_layout = "horizontal",
  show_status = false,
  className,
  onMoreClick,
  editMode = false,
}: PersonCardProps & { className?: string; onMoreClick?: () => void; editMode?: boolean }) {
  const { t } = useTranslation();
  const entity = useEntityStateStore((s) => s.getState(entity_id));
  const state = (entity?.state as string | undefined) ?? "unknown";
  const attrs = (entity?.attributes ?? {}) as { friendly_name?: string; entity_picture?: string };
  const unavailable = state === "unavailable" || state === "unknown";
  const isHome = state === "home";

  const displayName = title || attrs.friendly_name || entity_id;
  const picture = attrs.entity_picture;
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [picture]);
  const CustomIcon = iconName ? CARD_ICONS[iconName] : undefined;
  const showImage = !CustomIcon && !!picture && !imageFailed;
  const imageSrc = picture
    ? withBasePath(`/api/ha/media-image?entity_id=${encodeURIComponent(entity_id)}&t=${encodeURIComponent(picture)}`)
    : "";

  let statusText: string;
  if (unavailable) statusText = t("person.unavailable");
  else if (isHome) statusText = t("person.home");
  else if (state === "not_home") statusText = t("person.away");
  else statusText = state; // nome della zona (es. "Lavoro")

  const isSquare = card_layout === "square";

  const avatar = (
    <div className="relative h-11 w-11 shrink-0" aria-hidden>
      <div
        className={cn(
          "flex h-full w-full items-center justify-center overflow-hidden rounded-full text-[15px] font-semibold transition-all duration-200",
          isHome ? "bg-black/10 text-gray-700" : "bg-black/10 text-gray-500 dark:bg-white/15 dark:text-white/60",
          !isHome && showImage && "opacity-70 grayscale-[35%]"
        )}
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageSrc} alt="" className="h-full w-full object-cover" onError={() => setImageFailed(true)} />
        ) : CustomIcon ? (
          <CustomIcon className="h-[22px] w-[22px]" aria-hidden />
        ) : (
          initialsOf(displayName)
        )}
      </div>
      <span
        className={cn(
          "absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2",
          unavailable
            ? "border-white/80 bg-gray-400 dark:border-[#2b2a31]"
            : isHome
              ? "border-white bg-emerald-500"
              : "border-white/80 bg-gray-400 dark:border-[#2b2a31]"
        )}
      />
    </div>
  );

  const textBlock = (
    <div className={cn("flex min-w-0 flex-col items-start text-left", isSquare ? "min-h-0 flex-1 justify-end" : "flex-1 justify-center")}>
      <p className={cn("text-[13px] font-semibold leading-tight tracking-[-0.01em] text-inherit", isSquare ? "line-clamp-2" : "truncate")}>
        {displayName}
      </p>
      {show_status ? (
        <p className={cn("mt-0.5 truncate text-[12px] font-medium leading-none", isHome ? "text-gray-500" : "text-gray-500 dark:text-white/50")}>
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
        isHome ? "text-gray-600 hover:bg-black/5 hover:opacity-100" : "text-gray-500 hover:bg-black/5 hover:opacity-100 dark:text-white/80 dark:hover:bg-white/10"
      )}
      aria-label={t("person.options")}
    >
      <MoreVertical className="h-4 w-4" aria-hidden />
    </button>
  ) : null;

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
        isHome
          ? "border border-white/80 bg-white text-gray-900 shadow-[0_8px_28px_rgba(0,0,0,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] dark:border-white/50 dark:bg-[#f3f3f5] dark:text-gray-900"
          : "card-tile-off border border-black/5 bg-black/[0.07] text-gray-800 shadow-[0_8px_24px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl dark:border-white/10 dark:bg-white/10 dark:text-white/90 dark:shadow-[0_8px_28px_rgba(0,0,0,0.28)]",
        !editMode && "select-none",
        className
      )}
    >
      {isSquare ? (
        <>
          <div className="flex items-start justify-between gap-2">
            {avatar}
            {moreButton}
          </div>
          {textBlock}
        </>
      ) : (
        <>
          {avatar}
          {textBlock}
          {moreButton}
        </>
      )}
    </div>
  );
}
