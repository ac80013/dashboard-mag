/**
 * Settimana della raccolta rifiuti per un sensore testuale italiano ("Oggi: Umido", "Domani: Plastica").
 *
 * Il sensore conosce solo oggi e domani. Gli altri giorni si ricavano dalle raccolte che ha già
 * annunciato (storico di Home Assistant): per ogni giorno della settimana vale l'ultima registrata.
 */

import { parseItalianTrashSchedule, type TrashTheme } from "@/lib/trash-card";

/** Un cambio di stato del sensore, come lo restituisce lo storico di Home Assistant. */
export type TrashHistoryEntry = { state: string; at: string };

export type TrashWeekItem = { label: string; theme: TrashTheme };

export type TrashWeekDay = {
  /** Mezzanotte locale del giorno. */
  date: Date;
  /** live: annunciato dal sensore · pattern: dedotto dalla settimana tipo · unknown: mai visto. */
  source: "live" | "pattern" | "unknown";
  /** Il sensore ha detto "Nessuna raccolta". */
  none: boolean;
  items: TrashWeekItem[];
};

type DayInfo = { none: boolean; items: TrashWeekItem[] };
type Observed = { date: Date; info: DayInfo };

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Legge uno stato del sensore: a quale giorno si riferisce e cosa viene raccolto. */
function observe(state: unknown, ref: Date): Observed | null {
  const parsed = parseItalianTrashSchedule(state, ref);
  if (!parsed?.featured.date) return null;
  const pickups = parsed.none ? [] : [parsed.featured, ...parsed.upcoming];
  return {
    date: startOfDay(parsed.featured.date),
    info: {
      none: parsed.none,
      items: pickups.map((p) => ({ label: p.label ?? p.typeRaw, theme: p.theme })),
    },
  };
}

export function buildTrashWeek(input: {
  now?: Date;
  /** Stato attuale del sensore. */
  liveState?: unknown;
  history?: TrashHistoryEntry[];
  /** Quanti giorni mostrare a partire da oggi (1-14, default 7). */
  days?: number;
}): TrashWeekDay[] {
  const now = input.now ?? new Date();
  const days = Math.max(1, Math.min(14, Math.round(input.days ?? 7)));

  const observed = new Map<string, Observed>();
  const history = (input.history ?? [])
    .map((entry) => ({ state: entry.state, at: new Date(entry.at) }))
    .filter((entry) => !Number.isNaN(entry.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const entry of history) {
    const seen = observe(entry.state, entry.at);
    if (seen) observed.set(dayKey(seen.date), seen);
  }
  // Lo stato di adesso vince sempre su quello registrato.
  const live = input.liveState != null ? observe(input.liveState, now) : null;
  if (live) observed.set(dayKey(live.date), live);

  // Settimana tipo: per ogni giorno della settimana, l'ultima raccolta annunciata.
  const typical = new Map<number, DayInfo>();
  const chronological = [...observed.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const seen of chronological) typical.set(seen.date.getDay(), seen.info);

  const today = startOfDay(now);
  return Array.from({ length: days }, (_, i): TrashWeekDay => {
    const date = addDays(today, i);
    const seen = observed.get(dayKey(date));
    if (seen) return { date, source: "live", none: seen.info.none, items: seen.info.items };
    const pattern = typical.get(date.getDay());
    if (pattern) return { date, source: "pattern", none: pattern.none, items: pattern.items };
    return { date, source: "unknown", none: false, items: [] };
  });
}
