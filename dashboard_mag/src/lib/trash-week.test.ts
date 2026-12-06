import { describe, expect, it } from "vitest";
import { buildTrashWeek, type TrashHistoryEntry } from "./trash-week";

/** Ora locale (il test non dipende dal fuso orario del computer). */
function local(month: number, day: number, hour = 0, minute = 0): string {
  return new Date(2026, month - 1, day, hour, minute, 0, 120).toISOString();
}

/** Storico vero del sensore "Raccolta Rifiuti": alle 13 annuncia "Domani", a mezzanotte "Oggi". */
const HISTORY: TrashHistoryEntry[] = [
  { at: local(11, 24, 13), state: "Domani: Plastica" },
  { at: local(11, 25, 0), state: "Oggi: Plastica" },
  { at: local(11, 25, 13), state: "Domani: Umido, Vetro e Lattine" },
  { at: local(11, 26, 0), state: "Oggi: Umido, Vetro e Lattine" },
  { at: local(11, 26, 13), state: "Domani: Carta e Cartone" },
  { at: local(11, 27, 0), state: "Oggi: Carta e Cartone" },
  { at: local(11, 27, 13), state: "Domani: Umido" },
  { at: local(11, 28, 0), state: "Oggi: Umido" },
  { at: local(11, 28, 13), state: "Domani: Nessuna raccolta" },
  { at: local(11, 29, 0), state: "Oggi: Nessuna raccolta" },
  { at: local(11, 29, 13), state: "Domani: Indifferenziata" },
  { at: local(11, 30, 0), state: "Oggi: Indifferenziata" },
  { at: local(11, 30, 13), state: "Domani: Umido" },
  { at: local(12, 1, 0), state: "Oggi: Umido" },
  { at: local(12, 1, 13), state: "Domani: Plastica" },
  { at: local(12, 2, 0), state: "Oggi: Plastica" },
  { at: local(12, 2, 13), state: "Domani: Umido, Vetro e Lattine" },
  { at: local(12, 3, 0), state: "Oggi: Umido, Vetro e Lattine" },
  { at: local(12, 3, 13), state: "Domani: Carta e Cartone" },
  { at: local(12, 4, 0), state: "Oggi: Carta e Cartone" },
  { at: local(12, 4, 13), state: "Domani: Umido" },
];

// Venerdì 4 dicembre 2026, 18:34.
const NOW = new Date(2026, 11, 4, 18, 34);
const labels = (day: { items: { label: string }[] }) => day.items.map((i) => i.label);

describe("buildTrashWeek", () => {
  it("usa il sensore per oggi e domani e la settimana tipo per gli altri giorni", () => {
    const week = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history: HISTORY });
    expect(week).toHaveLength(7);
    expect(week.map((d) => d.date.getDate())).toEqual([4, 5, 6, 7, 8, 9, 10]);
    expect(week.map((d) => d.source)).toEqual(["live", "live", "pattern", "pattern", "pattern", "pattern", "pattern"]);
    expect(labels(week[0])).toEqual(["Carta e Cartone"]);
    expect(labels(week[1])).toEqual(["Umido"]);
    expect(week[2].none).toBe(true);
    expect(week[2].items).toEqual([]);
    expect(labels(week[3])).toEqual(["Indifferenziata"]);
    expect(labels(week[4])).toEqual(["Umido"]);
    expect(labels(week[5])).toEqual(["Plastica"]);
    expect(labels(week[6])).toEqual(["Umido", "Vetro e Lattine"]);
  });

  it("associa a ogni raccolta il bidone giusto", () => {
    const week = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history: HISTORY });
    expect(week[1].items[0].theme).toBe("gft");
    expect(week[3].items[0].theme).toBe("restafval");
    expect(week[5].items[0].theme).toBe("pmd");
    expect(week[6].items.map((i) => i.theme)).toEqual(["gft", "pmd"]);
  });

  it("senza storico mostra solo ciò che il sensore sa e lascia il resto sconosciuto", () => {
    const week = buildTrashWeek({ now: NOW, liveState: "Domani: Umido" });
    expect(week[0]).toMatchObject({ source: "unknown", items: [] });
    expect(week[1]).toMatchObject({ source: "live" });
    expect(labels(week[1])).toEqual(["Umido"]);
    // I giorni mai annunciati restano sconosciuti: niente invenzioni.
    expect(week.slice(2).every((d) => d.source === "unknown")).toBe(true);
  });

  it("lo stato di adesso vince su quello registrato", () => {
    const history: TrashHistoryEntry[] = [{ at: local(12, 4, 13), state: "Domani: Plastica" }];
    const week = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history });
    expect(labels(week[1])).toEqual(["Umido"]);
  });

  it("per ogni giorno della settimana vale l'ultima raccolta annunciata", () => {
    const history: TrashHistoryEntry[] = [
      ...HISTORY,
      // Lunedì 7 dicembre il calendario cambia: l'ultima registrazione per il lunedì è più recente.
      { at: local(12, 5, 13), state: "Domani: Nessuna raccolta" }, // domenica 6
    ];
    const week = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history });
    expect(week[2]).toMatchObject({ source: "live", none: true });
  });

  it("ignora stati che non sono raccolte e voci con data non valida", () => {
    const history: TrashHistoryEntry[] = [
      { at: local(12, 2, 0), state: "unavailable" },
      { at: "non-una-data", state: "Oggi: Plastica" },
      { at: local(12, 3, 0), state: "unknown" },
      ...HISTORY,
    ];
    const week = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history });
    expect(labels(week[5])).toEqual(["Plastica"]);
  });

  it("non dipende dall'ordine delle voci", () => {
    const shuffled = [...HISTORY].reverse();
    const a = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history: HISTORY });
    const b = buildTrashWeek({ now: NOW, liveState: "Domani: Umido", history: shuffled });
    expect(b.map((d) => labels(d))).toEqual(a.map((d) => labels(d)));
  });

  it("limita i giorni richiesti", () => {
    expect(buildTrashWeek({ now: NOW, days: 0 })).toHaveLength(1);
    expect(buildTrashWeek({ now: NOW, days: 30 })).toHaveLength(14);
    expect(buildTrashWeek({ now: NOW })).toHaveLength(7);
  });

  it("di mattina domani non è ancora annunciato: si usa la settimana tipo", () => {
    const morning = new Date(2026, 11, 4, 9, 0);
    // Storico fino a quel momento: l'annuncio di domani (ore 13) non c'è ancora.
    const history = HISTORY.filter((entry) => new Date(entry.at).getTime() <= morning.getTime());
    const week = buildTrashWeek({ now: morning, liveState: "Oggi: Carta e Cartone", history });
    expect(week[0]).toMatchObject({ source: "live" });
    expect(labels(week[0])).toEqual(["Carta e Cartone"]);
    expect(week[1]).toMatchObject({ source: "pattern" });
    expect(labels(week[1])).toEqual(["Umido"]);
  });
});
