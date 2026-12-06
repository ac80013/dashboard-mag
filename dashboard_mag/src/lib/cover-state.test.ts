import { describe, expect, it } from "vitest";
import { coverCapabilities, coverStatus, coverView } from "./cover-state";

const cover = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes });

describe("coverView", () => {
  it("riconosce una tapparella aperta", () => {
    expect(coverView(cover("open", { current_position: 100 }))).toEqual({
      unavailable: false,
      moving: false,
      isOpen: true,
      position: 100,
    });
  });

  it("riconosce una tapparella chiusa", () => {
    expect(coverView(cover("closed", { current_position: 0 }))).toEqual({
      unavailable: false,
      moving: false,
      isOpen: false,
      position: 0,
    });
  });

  it("senza posizione: chiusa = 0, ogni altro stato = 100", () => {
    expect(coverView(cover("closed")).position).toBe(0);
    expect(coverView(cover("open")).position).toBe(100);
    expect(coverView(cover("closed")).isOpen).toBe(false);
  });

  it("aperta solo in parte vale come aperta", () => {
    const view = coverView(cover("open", { current_position: 30 }));
    expect(view.isOpen).toBe(true);
    expect(view.position).toBe(30);
  });

  it("in apertura o in chiusura si muove", () => {
    expect(coverView(cover("opening", { current_position: 20 }))).toEqual({
      unavailable: false,
      moving: true,
      isOpen: true,
      position: 20,
    });
    expect(coverView(cover("closing", { current_position: 60 }))).toEqual({
      unavailable: false,
      moving: true,
      isOpen: true,
      position: 60,
    });
  });

  it("in chiusura arrivata a 0 non vale più come aperta", () => {
    const view = coverView(cover("closing", { current_position: 0 }));
    expect(view.moving).toBe(true);
    expect(view.isOpen).toBe(false);
  });

  it("stato «open» con posizione 0 vale come aperta (come la card Tapparella)", () => {
    expect(coverView(cover("open", { current_position: 0 })).isOpen).toBe(true);
  });

  it("non raggiungibile, sconosciuta o assente: spenta", () => {
    for (const entity of [cover("unavailable"), cover("unknown"), null, undefined, { state: null }, {}]) {
      const view = coverView(entity);
      expect(view.unavailable).toBe(true);
      expect(view.isOpen).toBe(false);
      expect(view.moving).toBe(false);
    }
  });
});

describe("coverCapabilities", () => {
  it("senza supported_features ammette tutti i comandi", () => {
    expect(coverCapabilities(cover("open"))).toEqual({
      canOpen: true,
      canClose: true,
      canStop: true,
      canSetPosition: true,
      supportsPosition: false,
    });
  });

  it("con una posizione nell'attributo ha la posizione da mostrare", () => {
    expect(coverCapabilities(cover("open", { current_position: 40 })).supportsPosition).toBe(true);
  });

  it("legge la bitmask di Home Assistant", () => {
    // 1 = apri, 2 = chiudi, 8 = ferma (niente posizione)
    expect(coverCapabilities(cover("open", { supported_features: 11 }))).toEqual({
      canOpen: true,
      canClose: true,
      canStop: true,
      canSetPosition: false,
      supportsPosition: false,
    });
    // 1 + 2 + 4 + 8: tutto, posizione compresa
    expect(coverCapabilities(cover("open", { supported_features: 15 }))).toEqual({
      canOpen: true,
      canClose: true,
      canStop: true,
      canSetPosition: true,
      supportsPosition: true,
    });
    // solo apri e chiudi
    const basic = coverCapabilities(cover("open", { supported_features: 3 }));
    expect(basic.canStop).toBe(false);
    expect(basic.canOpen && basic.canClose).toBe(true);
  });

  it("assente: ammette tutto ma senza posizione", () => {
    expect(coverCapabilities(null).canOpen).toBe(true);
    expect(coverCapabilities(undefined).supportsPosition).toBe(false);
  });
});

describe("coverStatus", () => {
  it("non disponibile", () => {
    expect(coverStatus(cover("unavailable"))).toEqual({ key: "cover.state.unavailable" });
    expect(coverStatus(null)).toEqual({ key: "cover.state.unavailable" });
  });

  it("in apertura e in chiusura", () => {
    expect(coverStatus(cover("opening", { current_position: 50 }))).toEqual({ key: "cover.state.opening" });
    expect(coverStatus(cover("closing", { current_position: 50 }))).toEqual({ key: "cover.state.closing" });
  });

  it("aperta in parte: percentuale arrotondata", () => {
    expect(coverStatus(cover("open", { current_position: 74.6 }))).toEqual({ key: "cover.openPercent", percent: 75 });
  });

  it("aperta del tutto, anche senza posizione", () => {
    expect(coverStatus(cover("open", { current_position: 100 }))).toEqual({ key: "cover.state.open" });
    expect(coverStatus(cover("open"))).toEqual({ key: "cover.state.open" });
  });

  it("chiusa", () => {
    expect(coverStatus(cover("closed", { current_position: 0 }))).toEqual({ key: "cover.state.closed" });
    expect(coverStatus(cover("closed"))).toEqual({ key: "cover.state.closed" });
  });
});
