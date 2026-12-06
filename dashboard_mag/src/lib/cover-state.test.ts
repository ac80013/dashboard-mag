import { describe, expect, it } from "vitest";
import { coverToggleService, coverView } from "./cover-state";

const cover = (state: string, current_position?: number) => ({
  state,
  attributes: current_position === undefined ? {} : { current_position },
});

describe("coverView", () => {
  it("riconosce una tapparella aperta e la chiude al tocco", () => {
    const view = coverView(cover("open"));
    expect(view).toEqual({ unavailable: false, moving: false, isOpen: true });
    expect(coverToggleService(view)).toBe("close_cover");
  });

  it("riconosce una tapparella chiusa e la apre al tocco", () => {
    const view = coverView(cover("closed", 0));
    expect(view).toEqual({ unavailable: false, moving: false, isOpen: false });
    expect(coverToggleService(view)).toBe("open_cover");
  });

  it("chiusa senza posizione vale come chiusa", () => {
    expect(coverView(cover("closed")).isOpen).toBe(false);
  });

  it("aperta solo in parte vale come aperta: il tocco la chiude", () => {
    const view = coverView(cover("open", 30));
    expect(view.isOpen).toBe(true);
    expect(coverToggleService(view)).toBe("close_cover");
  });

  it("in apertura o in chiusura il tocco la ferma", () => {
    const opening = coverView(cover("opening", 20));
    expect(opening).toEqual({ unavailable: false, moving: true, isOpen: true });
    expect(coverToggleService(opening)).toBe("stop_cover");

    const closing = coverView(cover("closing", 60));
    expect(closing).toEqual({ unavailable: false, moving: true, isOpen: true });
    expect(coverToggleService(closing)).toBe("stop_cover");
  });

  it("in chiusura arrivata a 0 non vale più come aperta", () => {
    const view = coverView(cover("closing", 0));
    expect(view.isOpen).toBe(false);
    expect(view.moving).toBe(true);
    expect(coverToggleService(view)).toBe("stop_cover");
  });

  it("stato «open» con posizione 0 vale come aperta (come la card Tapparella)", () => {
    expect(coverView(cover("open", 0)).isOpen).toBe(true);
  });

  it("non raggiungibile, sconosciuta o assente: pulsante spento", () => {
    for (const entity of [cover("unavailable"), cover("unknown"), null, undefined, { state: null }, {}]) {
      const view = coverView(entity);
      expect(view.unavailable).toBe(true);
      expect(view.isOpen).toBe(false);
      expect(view.moving).toBe(false);
    }
  });
});
