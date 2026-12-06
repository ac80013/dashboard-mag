"use client";

import { useEffect, useState } from "react";
import { MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useTranslation } from "@/hooks/use-translation";

/** Card "Data": giorno della settimana, numero grande, mese e anno. Facoltativi: ora e prossimo evento di un calendario. */
export function DateTileWidget({
  entity_id,
  show_time = false,
  show_event = false,
  className,
  onMoreClick,
}: {
  entity_id?: string;
  show_time?: boolean;
  show_event?: boolean;
  className?: string;
  onMoreClick?: () => void;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const calendar = useEntityStateStore((s) => (entity_id ? s.states[entity_id] : undefined));
  const attrs = (calendar?.attributes ?? {}) as { message?: string; start_time?: string; all_day?: boolean };

  const weekday = new Intl.DateTimeFormat("it-IT", { weekday: "long" }).format(now);
  const month = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(now);
  let eventTime = "";
  if (attrs.start_time && !attrs.all_day) {
    const d = new Date(attrs.start_time.replace(" ", "T"));
    if (!Number.isNaN(d.getTime())) eventTime = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(d);
  }

  return (
    <div
      className={cn(
        "glass-surface relative flex h-full w-full min-h-0 flex-col items-center justify-center overflow-hidden rounded-[1.35rem] px-3 py-3 text-center text-[#1B2437] dark:text-white",
        className
      )}
      data-date-tile
    >
      {onMoreClick ? (
        <button
          type="button"
          data-no-drag
          onClick={(e) => {
            e.stopPropagation();
            onMoreClick();
          }}
          className="tile-kebab-hit absolute right-2 top-2 rounded-lg p-1.5 opacity-50 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
          aria-label={t("common.options")}
        >
          <MoreVertical className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      {show_time ? <p className="text-lg font-semibold tabular-nums opacity-80">{time}</p> : null}
      <p className="text-sm font-medium capitalize opacity-70">{weekday}</p>
      <p className="text-7xl font-semibold leading-none tracking-tight tabular-nums">{now.getDate()}</p>
      <p className="mt-1 text-sm font-medium capitalize opacity-70">{month}</p>
      {show_event && attrs.message ? (
        <p className="mt-2 max-w-full truncate rounded-full bg-black/[0.06] px-3 py-1 text-xs font-medium dark:bg-white/10">
          {eventTime ? `${eventTime} · ` : ""}
          {attrs.message}
        </p>
      ) : null}
    </div>
  );
}
