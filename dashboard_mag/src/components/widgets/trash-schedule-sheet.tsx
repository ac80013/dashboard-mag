"use client";

import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { StackDetailSheet } from "@/components/widgets/stack-detail-sheet";
import { useTrashSchedule } from "@/components/widgets/trash-card-widget";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";
import {
  formatTrashDaysUntil,
  formatTrashPickupDateShort,
  formatTrashTypeLabel,
  normalizeTrashFractionEntityIds,
  parseItalianTrashSchedule,
  trashContainerImageSrc,
  trashDaysUntilFromDate,
  trashThemeChipStyle,
  type TrashPickup,
  type TrashTheme,
} from "@/lib/trash-card";
import { buildTrashWeek, type TrashHistoryEntry } from "@/lib/trash-week";
import { cn } from "@/lib/utils";
import { useEntityStateStore } from "@/stores/entity-state-store";
import type { WidgetConfig } from "@/stores/onboarding-store";

const LOCALE = "it-IT";

async function fetchTrashHistory(entityId: string): Promise<TrashHistoryEntry[]> {
  const res = await fetch(`/api/ha/trash-history?entity_id=${encodeURIComponent(entityId)}&days=28`);
  if (!res.ok) return [];
  const data = (await res.json()) as { entries?: TrashHistoryEntry[] };
  return Array.isArray(data.entries) ? data.entries : [];
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function FractionChip({ theme, label }: { theme: TrashTheme; label: string }) {
  const chip = trashThemeChipStyle(theme);
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 text-[13px] font-semibold",
        chip.bg,
        chip.fg
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local static container art */}
      <img
        src={withBasePath(trashContainerImageSrc(theme))}
        alt=""
        draggable={false}
        className="h-6 w-6 shrink-0 select-none object-contain object-bottom [-webkit-user-drag:none]"
        aria-hidden
      />
      <span className="truncate">{label}</span>
    </span>
  );
}

function DayRow({
  primary,
  secondary,
  highlight,
  children,
}: {
  primary: string;
  secondary: string;
  highlight?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-2xl bg-gray-50 px-3 py-2.5 dark:bg-white/5",
        highlight && "ring-2 ring-brand/40"
      )}
      data-trash-row
    >
      <div className="w-20 shrink-0">
        <p className="text-sm font-semibold text-gray-800 dark:text-white">{primary}</p>
        <p className="text-[11px] font-medium tabular-nums text-gray-500 dark:text-white/50">{secondary}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">{children}</div>
    </li>
  );
}

/** Sensore testuale italiano: oggi e domani dal sensore, gli altri giorni dalla settimana tipo. */
function WeekList({
  entityId,
  liveState,
}: {
  entityId: string;
  liveState: unknown;
}) {
  const { t } = useTranslation();
  const { data: history = [], isLoading } = useQuery({
    queryKey: ["trash-history", entityId],
    queryFn: () => fetchTrashHistory(entityId),
    staleTime: 5 * 60_000,
  });
  const week = useMemo(
    () => buildTrashWeek({ now: new Date(), liveState, history, days: 7 }),
    [liveState, history]
  );
  const hasPattern = week.some((day) => day.source === "pattern");

  return (
    <section>
      <h3 className="px-1 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-gray-400 dark:text-white/45">
        {t("trashSheet.week")}
      </h3>
      <ul className="flex flex-col gap-2">
        {week.map((day, i) => (
          <DayRow
            key={day.date.toISOString()}
            highlight={i === 0}
            primary={
              i === 0
                ? t("calendar.today")
                : i === 1
                  ? t("calendar.tomorrow")
                  : capitalize(day.date.toLocaleDateString(LOCALE, { weekday: "long" }))
            }
            secondary={day.date.toLocaleDateString(LOCALE, { day: "numeric", month: "short" }).replace(/\./g, "")}
          >
            {day.items.length > 0 ? (
              day.items.map((item) => <FractionChip key={item.label} theme={item.theme} label={item.label} />)
            ) : day.source === "unknown" ? (
              <span className="text-sm text-gray-400 dark:text-white/40">—</span>
            ) : (
              <span className="text-sm text-gray-500 dark:text-white/55">{t("trashCard.noPickup")}</span>
            )}
          </DayRow>
        ))}
      </ul>
      {isLoading ? (
        <p className="px-1 pt-3 text-xs text-gray-400 dark:text-white/45">{t("stackSheet.loading")}</p>
      ) : hasPattern ? (
        <p className="px-1 pt-3 text-xs leading-snug text-gray-400 dark:text-white/45">{t("trashSheet.patternNote")}</p>
      ) : null}
    </section>
  );
}

/** Altri sensori (con le date): elenco delle prossime raccolte, raggruppate per giorno. */
function UpcomingList({ pickups }: { pickups: TrashPickup[] }) {
  const { t } = useTranslation();
  const now = new Date();
  const groups = useMemo(() => {
    const byDay = new Map<string, { date: Date | null; items: TrashPickup[] }>();
    for (const pickup of pickups) {
      const key = pickup.date ? pickup.date.toDateString() : `unknown-${byDay.size}`;
      const group = byDay.get(key) ?? { date: pickup.date, items: [] };
      group.items.push(pickup);
      byDay.set(key, group);
    }
    return [...byDay.values()].sort(
      (a, b) => (a.date?.getTime() ?? Number.POSITIVE_INFINITY) - (b.date?.getTime() ?? Number.POSITIVE_INFINITY)
    );
  }, [pickups]);

  if (groups.length === 0) {
    return <p className="px-1 py-3 text-sm text-gray-400 dark:text-white/45">{t("trashSheet.noData")}</p>;
  }
  return (
    <section>
      <h3 className="px-1 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-gray-400 dark:text-white/45">
        {t("trashSheet.upcoming")}
      </h3>
      <ul className="flex flex-col gap-2">
        {groups.map((group, i) => {
          const days = trashDaysUntilFromDate(group.date, now);
          return (
            <DayRow
              key={group.date ? group.date.toDateString() : `u-${i}`}
              highlight={i === 0}
              primary={days != null ? formatTrashDaysUntil(days, "it") : "—"}
              secondary={formatTrashPickupDateShort(group.date, "it")}
            >
              {group.items.map((pickup) => (
                <FractionChip
                  key={`${pickup.theme}-${pickup.typeRaw}`}
                  theme={pickup.theme}
                  label={pickup.label ?? formatTrashTypeLabel(pickup.theme, pickup.typeRaw, "it")}
                />
              ))}
            </DayRow>
          );
        })}
      </ul>
    </section>
  );
}

/** Raccolta rifiuti: i giorni successivi. Si apre toccando la card dei rifiuti nella stack. */
export function TrashScheduleSheet({
  open,
  onClose,
  child,
}: {
  open: boolean;
  onClose: () => void;
  child: WidgetConfig;
}) {
  const { t } = useTranslation();
  const entityId = child.entity_id?.trim() || undefined;
  const primary = useEntityStateStore((s) => (entityId ? s.states[entityId] : undefined));
  const italian = primary ? parseItalianTrashSchedule(primary.state) : null;
  const fractionOverrides = useMemo(
    () => normalizeTrashFractionEntityIds(child.fraction_entity_ids),
    [child.fraction_entity_ids]
  );
  const showcaseTheme =
    child.demo_theme === "restafval" || child.demo_theme === "pmd" || child.demo_theme === "gft"
      ? child.demo_theme
      : undefined;
  const schedule = useTrashSchedule(
    entityId,
    child.date_entity_id,
    child.days_entity_id,
    fractionOverrides,
    showcaseTheme
  );
  const pickups = useMemo(() => [schedule.featured, ...schedule.upcoming], [schedule.featured, schedule.upcoming]);
  const noPickup = "noPickup" in schedule && schedule.noPickup === true;

  return (
    <StackDetailSheet open={open} onClose={onClose} title={child.title?.trim() || t("cardType.trash_card")}>
      {italian && entityId ? (
        <WeekList entityId={entityId} liveState={primary?.state} />
      ) : noPickup ? (
        <p className="px-1 py-3 text-sm text-gray-500 dark:text-white/55">{t("trashCard.noPickup")}</p>
      ) : (
        <UpcomingList pickups={pickups} />
      )}
    </StackDetailSheet>
  );
}
