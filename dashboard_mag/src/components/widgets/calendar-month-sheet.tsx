"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarEvent } from "@/app/api/ha/calendar/route";
import { StackDetailSheet } from "@/components/widgets/stack-detail-sheet";
import { useTranslation } from "@/hooks/use-translation";
import { formatCalendarTitle, subjectCodesFor } from "@/lib/calendar-titles";
import {
  addDays,
  eventEnd,
  eventStart,
  eventsOnDay,
  formatTime,
  isSameDay,
  localeOf,
  monthGridDays,
  monthNames,
  startOfMonth,
  toDateKey,
  weekDayNames,
} from "@/lib/calendar-utils";
import { cn } from "@/lib/utils";
import { hydrateCalendarStore, useCalendarStore } from "@/stores/calendar-store";

const CAL_DOT_COLORS = [
  "bg-rose-500",
  "bg-emerald-500",
  "bg-accent-orange",
  "bg-brand",
  "bg-cyan-400",
  "bg-pink-400",
] as const;

async function fetchRangeEvents(entityIds: string[], start: Date, end: Date): Promise<CalendarEvent[]> {
  const res = await fetch(
    `/api/ha/calendar?entityIds=${encodeURIComponent(entityIds.join(","))}&start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`
  );
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.events) ? (data.events as CalendarEvent[]) : [];
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function EventRow({
  event,
  color,
  locale,
}: {
  event: CalendarEvent;
  color: string;
  locale: string;
}) {
  const { t, language } = useTranslation();
  const titleCodes = useCalendarStore((s) => s.titleCodes);
  const title = useMemo(
    () => formatCalendarTitle(event.summary, subjectCodesFor(language, titleCodes)).title,
    [event.summary, language, titleCodes]
  );
  const when = event.allDay
    ? t("calendar.allDay")
    : `${formatTime(eventStart(event), locale)} – ${formatTime(eventEnd(event), locale)}`;
  return (
    <li className="flex gap-3 rounded-2xl bg-gray-50 px-3 py-2.5 dark:bg-white/5">
      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", color)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-gray-800 dark:text-white">
          {title || t("calendar.emptyTitle") || event.summary}
        </p>
        <p className="text-xs tabular-nums text-gray-500 dark:text-white/55">{when}</p>
        {event.location ? (
          <p className="truncate text-xs text-gray-400 dark:text-white/40">{event.location}</p>
        ) : null}
      </div>
    </li>
  );
}

/** Calendario del mese con gli eventi del giorno scelto: si apre toccando il calendario nella stack. */
export function CalendarMonthSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, language } = useTranslation();
  const locale = localeOf(language);
  const entityIds = useCalendarStore((s) => s.calendarEntityIds);
  const [today] = useState(() => startOfDay(new Date()));
  const [cursor, setCursor] = useState(() => startOfMonth(today));
  const [selected, setSelected] = useState(today);

  useEffect(() => {
    hydrateCalendarStore();
  }, []);

  const days = useMemo(() => monthGridDays(cursor), [cursor]);
  const gridStart = days[0];
  const gridEnd = useMemo(() => addDays(days[days.length - 1], 1), [days]);

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["stack-calendar-sheet", entityIds, toDateKey(gridStart)],
    queryFn: () => fetchRangeEvents(entityIds, gridStart, gridEnd),
    enabled: entityIds.length > 0,
    refetchInterval: 60_000,
  });

  const colorMap = useMemo(() => {
    const map: Record<string, string> = {};
    entityIds.forEach((id, i) => {
      map[id] = CAL_DOT_COLORS[i % CAL_DOT_COLORS.length];
    });
    return map;
  }, [entityIds]);

  const busyDays = useMemo(() => {
    const keys = new Set<string>();
    for (const day of days) {
      if (eventsOnDay(events, day).length > 0) keys.add(toDateKey(day));
    }
    return keys;
  }, [events, days]);

  const selectedEvents = useMemo(() => eventsOnDay(events, selected), [events, selected]);
  const weekdays = useMemo(() => weekDayNames(locale, "short"), [locale]);
  const monthLabel = `${capitalize(monthNames(locale)[cursor.getMonth()] ?? "")} ${cursor.getFullYear()}`;
  const selectedLabel = capitalize(
    selected.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })
  );
  const onCurrentView = isSameDay(selected, today) && cursor.getMonth() === today.getMonth() && cursor.getFullYear() === today.getFullYear();

  function goMonth(delta: number) {
    const next = startOfMonth(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1));
    setCursor(next);
    setSelected(next.getMonth() === today.getMonth() && next.getFullYear() === today.getFullYear() ? today : next);
  }

  function goToday() {
    setCursor(startOfMonth(today));
    setSelected(today);
  }

  return (
    <StackDetailSheet open={open} onClose={onClose} title={t("cardType.calendar_card")}>
      <div className="flex items-center justify-between pb-2">
        <button
          type="button"
          onClick={() => goMonth(-1)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-gray-600 hover:bg-black/5 dark:text-white/80 dark:hover:bg-white/10"
          aria-label={t("stackSheet.prevMonth")}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={goToday}
          disabled={onCurrentView}
          className="rounded-full px-3 py-1.5 text-base font-semibold tracking-tight enabled:hover:bg-black/5 dark:enabled:hover:bg-white/10"
          aria-label={t("calendar.today")}
          data-calendar-month-label
        >
          {monthLabel}
        </button>
        <button
          type="button"
          onClick={() => goMonth(1)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-gray-600 hover:bg-black/5 dark:text-white/80 dark:hover:bg-white/10"
          aria-label={t("stackSheet.nextMonth")}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 pb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-white/40">
        {weekdays.map((name, i) => (
          <span key={i}>{name.replace(/\./g, "")}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5" data-calendar-grid>
        {days.map((day) => {
          const key = toDateKey(day);
          const inMonth = day.getMonth() === cursor.getMonth();
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, selected);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(day)}
              aria-pressed={isSelected}
              aria-label={day.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
              data-day={key}
              className={cn(
                "relative mx-auto flex h-11 w-11 items-center justify-center rounded-full text-[15px] tabular-nums transition-colors",
                isSelected
                  ? "bg-brand font-semibold text-white"
                  : inMonth
                    ? "text-gray-800 hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
                    : "text-gray-300 hover:bg-black/5 dark:text-white/25 dark:hover:bg-white/10",
                isToday && !isSelected && "font-semibold text-brand ring-2 ring-brand/60"
              )}
            >
              {day.getDate()}
              {busyDays.has(key) ? (
                <span
                  className={cn(
                    "absolute bottom-1 h-1 w-1 rounded-full",
                    isSelected ? "bg-white" : "bg-brand/70"
                  )}
                  aria-hidden
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <section className="mt-4">
        <h3 className="px-1 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-gray-400 dark:text-white/45">
          {selectedLabel}
        </h3>
        {entityIds.length === 0 ? (
          <div className="rounded-2xl bg-gray-50 px-4 py-4 text-sm dark:bg-white/5">
            <p className="font-medium text-gray-700 dark:text-white/80">{t("calendar.noCalendars")}</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-white/50">{t("calendar.noCalendarsHint")}</p>
          </div>
        ) : isLoading ? (
          <p className="px-1 py-3 text-sm text-gray-400 dark:text-white/45">{t("stackSheet.loading")}</p>
        ) : selectedEvents.length === 0 ? (
          <p className="px-1 py-3 text-sm text-gray-400 dark:text-white/45">{t("calendar.noEvents")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {selectedEvents.map((event, i) => (
              <EventRow
                key={`${event.entityId}-${event.start}-${i}`}
                event={event}
                color={colorMap[event.entityId] ?? CAL_DOT_COLORS[0]}
                locale={locale}
              />
            ))}
          </ul>
        )}
      </section>
    </StackDetailSheet>
  );
}
