import { describe, expect, it } from "vitest";
import { agoLabel, applyPresence, isFeminineName, mapTiles, parseTile, presencePhrase, worldPixel, type PresenceEvent } from "./presence";

const NOW = new Date(2026, 11, 30, 19, 45).getTime();
const MIN = 60_000;
const who = (state: string, lastChanged = NOW, name = "Giulia") => ({ entityId: `person.${name.toLowerCase()}`, name, state, lastChanged });

describe("arrivi e uscite", () => {
  it("usa il maschile e il femminile giusto", () => {
    expect(presencePhrase("Giulia", "in")).toBe("Giulia è rientrata");
    expect(presencePhrase("Antony", "in")).toBe("Antony è rientrato");
    expect(presencePhrase("Antony", "out")).toBe("Antony è uscito");
    expect(isFeminineName("Andrea Rossi")).toBe(false);
    expect(isFeminineName("Beatrice")).toBe(true);
  });

  it("al primo avvio impara dove sono tutti senza avvisare", () => {
    const r = applyPresence([who("home")], {}, [], NOW);
    expect(r.known).toEqual({ "person.giulia": "home" });
    expect(r.events).toEqual([]);
  });

  it("avvisa per uscita e rientro, non per il passaggio tra zone fuori casa", () => {
    const out = applyPresence([who("not_home")], { "person.giulia": "home" }, [], NOW);
    expect(out.events[0]).toMatchObject({ direction: "out", toast: true, name: "Giulia" });
    const zone = applyPresence([who("Studio", NOW + 10 * MIN)], out.known, out.events, NOW + 10 * MIN);
    expect(zone.events).toHaveLength(1);
    const back = applyPresence([who("home", NOW + 60 * MIN)], zone.known, zone.events, NOW + 60 * MIN);
    expect(back.events.map((e) => e.direction)).toEqual(["in", "out"]);
  });

  it("un riavvio di Home Assistant (stato sconosciuto) non crea avvisi", () => {
    const gone = applyPresence([who("unknown")], { "person.giulia": "home" }, [], NOW);
    expect(gone.known["person.giulia"]).toBe("home");
    expect(applyPresence([who("home")], gone.known, gone.events, NOW).events).toEqual([]);
  });

  it("GPS che balla: esce e rientra in un minuto, non resta niente", () => {
    const out = applyPresence([who("not_home")], { "person.giulia": "home" }, [], NOW);
    expect(applyPresence([who("home", NOW + MIN)], out.known, out.events, NOW + MIN).events).toEqual([]);
  });

  it("se il tablet era spento l'evento resta nella campanella con l'ora vera, senza avviso", () => {
    const r = applyPresence([who("home", NOW - 90 * MIN)], { "person.giulia": "not_home" }, [], NOW);
    expect(r.events[0]).toMatchObject({ at: NOW - 90 * MIN, toast: false });
  });

  it("butta gli eventi più vecchi di un giorno", () => {
    const old: PresenceEvent = { id: "x", entityId: "person.antony", name: "Antony", direction: "in", at: NOW - 25 * 60 * MIN, toast: false };
    expect(applyPresence([], {}, [old], NOW)).toMatchObject({ events: [], changed: true });
  });

  it("scrive il tempo passato", () => {
    expect([agoLabel(NOW, NOW), agoLabel(NOW - 5 * MIN, NOW), agoLabel(NOW - 65 * MIN, NOW)]).toEqual(["adesso", "5 min fa", "18:40"]);
  });
});

describe("mappa", () => {
  it("calcola il riquadro giusto (Roma, zoom 15)", () => {
    const p = worldPixel(41.8902, 12.4922, 15);
    expect([Math.floor(p.x / 256), Math.floor(p.y / 256)]).toEqual([17521, 12177]);
  });

  it("i riquadri coprono tutta la mappa e il punto è al centro", () => {
    const tiles = mapTiles(41.8902, 12.4922, 15, 340, 190);
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left)) + 256).toBeGreaterThanOrEqual(340);
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.top)) + 256).toBeGreaterThanOrEqual(190);
    expect(tiles.length).toBeLessThanOrEqual(6);
  });

  it("accetta solo riquadri veri", () => {
    expect(parseTile("15", "17521", "12177")).toEqual({ z: 15, x: 17521, y: 12177 });
    for (const bad of [["9", "1", "1"], ["15", "99999", "1"], ["15", "-1", "1"], ["15", "1/../2", "1"], [null, "1", "1"]] as const) {
      expect(parseTile(bad[0], bad[1], bad[2])).toBeNull();
    }
  });
});
