"use client";

import { memo, useMemo } from "react";
import { MoreVertical } from "lucide-react";
import type { TrashCardProps } from "./widget-types";
import { cn } from "@/lib/utils";
import { withBasePath } from "@/lib/base-path";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useTranslation } from "@/hooks/use-translation";
import {
  TRASH_CARD_DEFAULT_HEIGHT,
  TRASH_CARD_DEFAULT_WIDTH,
  TRASH_CARD_FULL_SIZE,
  buildTrashSchedule,
  clampTrashCardHeight,
  clampTrashCardWidth,
  discoverTrashDaysUntilEntity,
  discoverTrashFractionEntities,
  formatTrashDaysUntil,
  formatTrashPickupDate,
  formatTrashPickupDateShort,
  formatTrashTypeLabel,
  mergeTrashFractionEntities,
  parseItalianTrashSchedule,
  normalizeTrashFractionEntityIds,
  resolveTrashDaysUntil,
  resolveTrashPickup,
  trashCardDensity,
  trashContainerImageSrc,
  trashDemoSchedule,
  trashFractionEntityIdsList,
  type TrashFractionEntityIds,
  type TrashLocale,
  type TrashPickup,
  type TrashTheme,
} from "@/lib/trash-card";

export function useTrashSchedule(
  entityId: string | undefined,
  dateEntityId: string | undefined,
  daysEntityId: string | undefined,
  fractionOverrides: TrashFractionEntityIds | undefined,
  /** Dev / unbound showcase only — ignored when HA entities are bound. */
  showcaseTheme?: TrashTheme
) {
  const primary = useEntityStateStore((s) => (entityId ? s.states[entityId] : undefined));
  const dateEnt = useEntityStateStore((s) =>
    dateEntityId ? s.states[dateEntityId] : undefined
  );
  const daysEntBound = useEntityStateStore((s) =>
    daysEntityId ? s.states[daysEntityId] : undefined
  );
  // Recompute when HA state ticks — discovery reads the latest map inside the memo.
  const updatedAt = useEntityStateStore((s) => s.updatedAt);

  return useMemo(() => {
    const states = useEntityStateStore.getState().states;
    // Sensore testuale italiano ("Oggi: Umido"): usa direttamente quel testo.
    const italian = primary ? parseItalianTrashSchedule(primary.state) : null;
    if (italian) {
      return {
        featured: italian.featured,
        upcoming: italian.upcoming,
        daysUntil: italian.daysUntil as number | null,
        isDemo: false,
        noPickup: italian.none,
      };
    }
    const snapshots = Object.values(states).map((ent) => ({
      entity_id: ent.entity_id,
      state: ent.state,
      attributes: ent.attributes,
    }));
    const discovered = discoverTrashFractionEntities(snapshots);
    const resolvedFractions = mergeTrashFractionEntities(discovered, fractionOverrides);
    const fractionIds = trashFractionEntityIdsList(resolvedFractions);
    const discoveredDaysId = discoverTrashDaysUntilEntity(snapshots);
    const resolvedDaysId = daysEntityId?.trim() || discoveredDaysId;

    const live = resolveTrashPickup({
      primaryEntity: primary
        ? { entity_id: entityId, state: primary.state, attributes: primary.attributes }
        : entityId
          ? { entity_id: entityId, state: null, attributes: {} }
          : null,
      dateEntity: dateEnt
        ? { entity_id: dateEntityId, state: dateEnt.state, attributes: dateEnt.attributes }
        : dateEntityId
          ? { entity_id: dateEntityId, state: null, attributes: {} }
          : null,
      fallbackTheme: "gft",
    });

    // Fraction sensors supply per-type upcoming dates. When date_entity_id is set,
    // that binding (+ next-type) is the featured/next pickup; auto-discovery only
    // fills themes without that explicit next binding.
    const related = fractionIds
      .map((id) => states[id])
      .filter(Boolean)
      .map((ent) => ({
        entity_id: ent.entity_id,
        state: ent.state,
        attributes: ent.attributes,
      }));

    const hasBinding = Boolean(
      entityId || dateEntityId || daysEntityId || fractionIds.length > 0
    );
    const preferPrimaryAsFeatured = Boolean(dateEntityId);

    if (!hasBinding) {
      // Unbound cards follow next-fraction order unless a showcase theme is forced (dev preview).
      if (showcaseTheme) {
        const demo = trashDemoSchedule(showcaseTheme);
        return {
          ...demo,
          daysUntil: resolveTrashDaysUntil({ featuredDate: demo.featured.date }),
          isDemo: true,
          discovered,
          resolvedFractions,
          resolvedDaysId,
        };
      }
      const demo = buildTrashSchedule({
        primary: null,
        fallbackTheme: "gft",
        fillMissingWithDemo: true,
      });
      return {
        ...demo,
        daysUntil: resolveTrashDaysUntil({ featuredDate: demo.featured.date }),
        isDemo: true,
        discovered,
        resolvedFractions,
        resolvedDaysId,
      };
    }

    const schedule = buildTrashSchedule({
      primary: live,
      entities: related,
      fallbackTheme: live?.theme ?? "gft",
      // Never invent dates when HA fraction/type sensors are bound.
      fillMissingWithDemo: false,
      preferPrimaryAsFeatured,
    });

    const daysEntity = resolvedDaysId
      ? daysEntBound && daysEntityId === resolvedDaysId
        ? {
            entity_id: daysEntityId,
            state: daysEntBound.state,
            attributes: daysEntBound.attributes,
          }
        : states[resolvedDaysId]
          ? {
              entity_id: resolvedDaysId,
              state: states[resolvedDaysId].state,
              attributes: states[resolvedDaysId].attributes,
            }
          : null
      : null;

    return {
      ...schedule,
      daysUntil: resolveTrashDaysUntil({
        daysEntity,
        dateEntity: dateEnt
          ? {
              entity_id: dateEntityId,
              state: dateEnt.state,
              attributes: dateEnt.attributes,
            }
          : null,
        typeEntity: primary
          ? {
              entity_id: entityId,
              state: primary.state,
              attributes: primary.attributes,
            }
          : null,
        featuredDate: schedule.featured.date,
      }),
      isDemo: false,
      discovered,
      resolvedFractions,
      resolvedDaysId,
    };
  }, [
    entityId,
    dateEntityId,
    daysEntityId,
    primary,
    dateEnt,
    daysEntBound,
    updatedAt,
    showcaseTheme,
    fractionOverrides,
  ]);
}

/** Upcoming fraction: type + date vertically centered beside the bin. */
function UpcomingCell({
  pickup,
  locale,
  compact,
}: {
  pickup: TrashPickup;
  locale: TrashLocale;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 items-center",
        compact ? "gap-1.5" : "gap-2.5"
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local static container art */}
      <img
        src={withBasePath(trashContainerImageSrc(pickup.theme))}
        alt=""
        draggable={false}
        className={cn(
          "shrink-0 select-none object-contain object-bottom [-webkit-user-drag:none]",
          compact ? "h-12 w-12" : "h-14 w-14"
        )}
        aria-hidden
      />
      <div className="min-w-0 overflow-hidden">
        <p
          className={cn(
            "truncate font-semibold leading-tight tracking-tight text-[#1B2437] dark:text-white/90",
            compact ? "text-xs" : "text-sm"
          )}
        >
          {pickup.label ?? formatTrashTypeLabel(pickup.theme, pickup.typeRaw, locale, { compact })}
        </p>
        <p
          className={cn(
            "truncate font-medium tabular-nums leading-tight text-[#4E5D73] dark:text-white/70",
            compact ? "text-[11px]" : "text-[13px]"
          )}
        >
          {formatTrashPickupDateShort(pickup.date, locale)}
        </p>
      </div>
    </div>
  );
}

export const TrashCardWidget = memo(function TrashCardWidget({
  title,
  entity_id,
  date_entity_id,
  days_entity_id,
  fraction_entity_ids,
  demo_theme,
  width,
  height,
  className,
  onMoreClick,
}: TrashCardProps & {
  className?: string;
  onMoreClick?: () => void;
}) {
  const { t, language } = useTranslation();
  const locale: TrashLocale = "it";
  const showcaseTheme =
    demo_theme === "restafval" || demo_theme === "pmd" || demo_theme === "gft"
      ? demo_theme
      : undefined;
  const fractionOverrides = useMemo(
    () => normalizeTrashFractionEntityIds(fraction_entity_ids),
    [fraction_entity_ids]
  );
  const schedule = useTrashSchedule(
    entity_id,
    date_entity_id,
    days_entity_id,
    fractionOverrides,
    showcaseTheme
  );
  const { featured, upcoming: allUpcoming, daysUntil } = schedule;
  // Raccolte nello stesso giorno della prima (es. Umido + Vetro e Lattine): si mostrano insieme.
  const sameDayKey = (d: Date | null | undefined) => (d ? d.toDateString() : null);
  const featuredDayKey = sameDayKey(featured.date);
  const sameDay = featuredDayKey ? allUpcoming.filter((p) => sameDayKey(p.date) === featuredDayKey) : [];
  const upcoming = featuredDayKey ? allUpcoming.filter((p) => sameDayKey(p.date) !== featuredDayKey) : allUpcoming;
  const group = [featured, ...sameDay];
  const grouped = group.length > 1;
  const noPickup = "noPickup" in schedule && schedule.noPickup === true;

  const cardW = clampTrashCardWidth(width ?? TRASH_CARD_DEFAULT_WIDTH);
  const cardH = clampTrashCardHeight(height ?? TRASH_CARD_DEFAULT_HEIGHT);
  // Sotto i 240 px il contenuto si rimpicciolisce in scala (la card resta nitida e leggibile).
  const scale = Math.min(1, cardW / TRASH_CARD_FULL_SIZE, cardH / TRASH_CARD_FULL_SIZE);
  const layoutW = cardW / scale;
  const layoutH = cardH / scale;
  const compact = trashCardDensity(layoutW, layoutH) === "compact";
  const heading = title?.trim() || t("trashCard.nextCollection");
  const featuredLabel = noPickup ? t("trashCard.noPickup") : (featured.label ?? formatTrashTypeLabel(featured.theme, featured.typeRaw, locale));
  const featuredDate = noPickup ? "" : formatTrashPickupDate(featured.date, locale);
  const daysLabel = formatTrashDaysUntil(daysUntil, locale);

  const card = (
    <div
      className={cn(
        "glass-surface relative h-full w-full min-h-0 overflow-hidden rounded-[1.35rem] text-[#1B2437] shadow-[0_18px_50px_rgba(15,23,42,0.12)] dark:text-white dark:shadow-[0_18px_50px_rgba(0,0,0,0.65)]",
        className
      )}
      style={{ width: "100%", height: "100%" }}
      data-trash-theme={featured.theme}
    >
      {onMoreClick ? (
        <button
          type="button"
          data-no-drag
          data-no-page-swipe
          onClick={(e) => {
            e.stopPropagation();
            onMoreClick();
          }}
          className={cn(
            "tile-kebab-hit absolute z-[4] rounded-lg p-1.5 text-[#1B2437]/30 transition-colors hover:bg-black/5 hover:text-[#1B2437]/65 dark:text-white/30 dark:hover:bg-white/10 dark:hover:text-white/65",
            compact ? "right-2 top-2" : "right-2.5 top-2.5"
          )}
          aria-label={t("common.options")}
        >
          <MoreVertical className={compact ? "h-4 w-4" : "h-5 w-5"} aria-hidden />
        </button>
      ) : null}

      <div
        className={cn(
          "relative z-[2] flex h-full min-h-0 flex-col",
          compact ? "gap-2 px-3 py-3" : "gap-3.5 px-5 py-5"
        )}
      >
        <h2 className="relative z-[3] pr-8 text-[1.2rem] font-semibold leading-snug tracking-tight text-[#1B2437] dark:text-white">
          {heading}
        </h2>

        {grouped && !noPickup ? (
          <div className="relative min-h-0 min-w-0 flex-1">
            <div className="flex h-full min-h-0 flex-col justify-center gap-1.5 px-1">
              {group.map((pickup, index) => (
                <div key={`${pickup.theme}-${index}`} className="flex min-w-0 items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local static container art */}
                  <img
                    src={withBasePath(trashContainerImageSrc(pickup.theme))}
                    alt=""
                    draggable={false}
                    className={cn("shrink-0 select-none object-contain object-bottom [-webkit-user-drag:none]", compact ? "h-10 w-10" : "h-14 w-14")}
                    aria-hidden
                  />
                  <p className={cn("min-w-0 truncate font-bold tracking-tight text-[#1B2437] dark:text-white", compact ? "text-sm" : "text-lg")}>
                    {pickup.label ?? formatTrashTypeLabel(pickup.theme, pickup.typeRaw, locale)}
                  </p>
                </div>
              ))}
              <p className={cn("font-medium tabular-nums text-[#4E5D73] dark:text-white/65", compact ? "truncate text-xs" : "whitespace-nowrap text-base")}>
                {featuredDate}
                {daysLabel ? ` · ${daysLabel}` : ""}
              </p>
            </div>
          </div>
        ) : (
          <>
        {/* Featured: large bin half-bleed from the left edge + copy on the right */}
        <div className="relative min-h-0 min-w-0 flex-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- local static container art */}
          {!noPickup && <img
            key={featured.theme}
            src={withBasePath(trashContainerImageSrc(featured.theme))}
            alt=""
            draggable={false}
            className={cn(
              "pointer-events-none absolute top-1/2 z-[1] -translate-y-1/2 select-none object-contain object-bottom [-webkit-user-drag:none]",
              // Mostly half-bleed from the left, nudged a bit further onto the card.
              compact
                ? "left-0 h-[9.5rem] w-[9.5rem] -translate-x-[calc(38%+0.75rem)]"
                : "left-0 h-[12rem] w-[12rem] -translate-x-[calc(38%+1.25rem)]"
            )}
            aria-hidden
          />}
          <div
            className={cn(
              "relative z-[2] flex h-full min-h-0 flex-col justify-center",
              noPickup ? "px-1" : compact ? "pl-[48%] pr-1" : "pl-[52%] pr-2"
            )}
          >
            <p
              className={cn(
                "truncate font-bold tracking-tight text-[#1B2437] dark:text-white",
                compact ? "text-base" : "text-xl"
              )}
            >
              {featuredLabel}
            </p>
            <p
              className={cn(
                "font-medium tabular-nums text-[#4E5D73] dark:text-white/65",
                compact ? "mt-0.5 truncate text-xs" : "mt-1 whitespace-nowrap text-base"
              )}
            >
              {featuredDate}
            </p>
            {daysLabel ? (
              <p
                className={cn(
                  "truncate font-medium text-[#4E5D73]/90 dark:text-white/55",
                  compact ? "mt-0.5 text-[11px] leading-tight" : "mt-0.5 text-sm"
                )}
              >
                {daysLabel}
              </p>
            ) : null}
          </div>
        </div>
          </>
        )}

        {upcoming.length > 0 ? (
          <div
            className={cn(
              "relative z-[3] flex shrink-0 items-stretch border-t border-[#1B2437]/08 dark:border-white/10",
              compact ? "gap-1 pt-2" : "gap-2 pt-3"
            )}
          >
            {upcoming.map((pickup, index) => (
              <div key={`${pickup.theme}-${index}`} className="flex min-w-0 flex-1 items-stretch">
                {index > 0 ? (
                  <div
                    className={cn(
                      "w-px self-stretch bg-[#1B2437]/10 dark:bg-white/10",
                      compact ? "mr-1" : "mr-2"
                    )}
                    aria-hidden
                  />
                ) : null}
                <UpcomingCell pickup={pickup} locale={locale} compact={compact} />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (scale >= 1) return card;
  return (
    <div className="relative h-full w-full overflow-hidden">
      <div style={{ width: layoutW, height: layoutH, transform: `scale(${scale})`, transformOrigin: "top left" }}>{card}</div>
    </div>
  );
});
