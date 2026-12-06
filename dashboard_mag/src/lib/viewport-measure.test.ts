import { describe, expect, it } from "vitest";
import { fitStage } from "./screen-stage";
import { measureViewport, NO_INSETS, readInsets, sameViewport } from "./viewport-measure";

const BARS = { top: 24, right: 0, bottom: 48, left: 0 };

describe("misura dello schermo da riempire", () => {
  it("fuori dallo schermo intero in Home Assistant è la finestra com'è", () => {
    expect(measureViewport({ innerWidth: 1280, innerHeight: 744, fullscreen: false, embedded: true })).toEqual({
      width: 1280,
      height: 744,
    });
    // PC con la pagina aperta da sola, anche a schermo intero: nessuna correzione
    expect(
      measureViewport({
        innerWidth: 1920,
        innerHeight: 1080,
        screenWidth: 1920,
        screenHeight: 1080,
        fullscreen: true,
        embedded: false,
        hostInsets: BARS,
      })
    ).toEqual({ width: 1920, height: 1080 });
  });

  it("a schermo intero una finestra più alta dello schermo viene riportata alla sua misura", () => {
    const view = measureViewport({
      innerWidth: 1280,
      innerHeight: 856,
      screenWidth: 1280,
      screenHeight: 800,
      clampToScreen: true,
      fullscreen: true,
      embedded: true,
    });
    expect(view).toEqual({ width: 1280, height: 800 });
  });

  it("sul computer (o senza il permesso) la finestra non si tocca, anche se sembra più grande dello schermo", () => {
    expect(
      measureViewport({
        innerWidth: 2400,
        innerHeight: 1350,
        screenWidth: 1920,
        screenHeight: 1080,
        fullscreen: true,
        embedded: true,
      })
    ).toEqual({ width: 2400, height: 1350 });
  });

  it("con la pagina rimpicciolita dal browser la finestra in pixel della pagina supera lo schermo e va lasciata com'è", () => {
    // Zoom 80%: la finestra è 1920 / 0.8 = 2400 pixel di pagina, ma la finestra del browser (outerWidth) resta 1920
    expect(
      measureViewport({
        innerWidth: 2400,
        innerHeight: 1350,
        outerWidth: 1920,
        screenWidth: 1920,
        screenHeight: 1080,
        clampToScreen: true,
        fullscreen: true,
        embedded: true,
      })
    ).toEqual({ width: 2400, height: 1350 });
  });

  it("lo schermo che non gira (iOS dà sempre le misure in verticale) non rimpicciolisce niente", () => {
    const view = measureViewport({
      innerWidth: 1180,
      innerHeight: 820,
      screenWidth: 820,
      screenHeight: 1180,
      clampToScreen: true,
      fullscreen: true,
      embedded: true,
    });
    expect(view).toEqual({ width: 1180, height: 820 });
  });

  it("con la pagina ingrandita o rimpicciolita le misure dello schermo non si confrontano", () => {
    const view = measureViewport({
      innerWidth: 1600,
      innerHeight: 1000,
      screenWidth: 800,
      screenHeight: 600,
      clampToScreen: true,
      fullscreen: true,
      embedded: true,
      zoomed: true,
    });
    expect(view).toEqual({ width: 1600, height: 1000 });
  });

  it("le barre di Android sopra lo schermo intero tolgono la fascia in alto e in basso", () => {
    const view = measureViewport({
      innerWidth: 1280,
      innerHeight: 800,
      screenWidth: 1280,
      screenHeight: 800,
      fullscreen: true,
      embedded: true,
      ownInsets: NO_INSETS,
      hostInsets: BARS,
    });
    expect(view).toEqual({ width: 1280, height: 728, insetTop: 24 });
  });

  it("se la pagina già conosce le fasce non si tolgono due volte", () => {
    const view = measureViewport({
      innerWidth: 1280,
      innerHeight: 800,
      fullscreen: true,
      embedded: true,
      ownInsets: { top: 24, right: 0, bottom: 0, left: 0 },
      hostInsets: BARS,
    });
    expect(view).toEqual({ width: 1280, height: 800 });
  });

  it("una fascia assurda (più di un quarto della finestra) si ignora", () => {
    const view = measureViewport({
      innerWidth: 1280,
      innerHeight: 800,
      fullscreen: true,
      embedded: true,
      hostInsets: { top: 500, right: 0, bottom: 0, left: 0 },
    });
    expect(view).toEqual({ width: 1280, height: 800 });
    expect(
      measureViewport({
        innerWidth: 1280,
        innerHeight: 800,
        fullscreen: true,
        embedded: true,
        hostInsets: { top: Number.NaN, right: -5, bottom: Infinity, left: 0 },
      })
    ).toEqual({ width: 1280, height: 800 });
  });

  it("le fasce a sinistra e a destra (taglio dello schermo) spostano la tela da quel lato", () => {
    const view = measureViewport({
      innerWidth: 1280,
      innerHeight: 800,
      fullscreen: true,
      embedded: true,
      hostInsets: { top: 0, right: 32, bottom: 0, left: 48 },
    });
    expect(view).toEqual({ width: 1200, height: 800, insetLeft: 48 });
  });

  it("la tela parte dopo le fasce e sta dentro la parte libera", () => {
    const view = measureViewport({
      innerWidth: 1280,
      innerHeight: 800,
      fullscreen: true,
      embedded: true,
      hostInsets: BARS,
    });
    const geometry = fitStage(view, { w: 1280, h: 728 });
    expect(geometry.active).toBe(true);
    expect(geometry.scale).toBe(1);
    expect(geometry.top).toBe(24);
    expect(geometry.top + geometry.height * geometry.scale).toBeLessThanOrEqual(800 - 48);
    // Senza fasce la tela parte dal bordo, come prima
    expect(fitStage({ width: 1280, height: 800 }, { w: 1280, h: 800 }).top).toBe(0);
  });
});

describe("confronto e lettura delle fasce", () => {
  it("due misure sono uguali solo se lo sono anche le fasce", () => {
    expect(sameViewport({ width: 1, height: 2 }, { width: 1, height: 2 })).toBe(true);
    expect(sameViewport({ width: 1, height: 2 }, { width: 1, height: 3 })).toBe(false);
    expect(sameViewport({ width: 1, height: 2, insetTop: 0 }, { width: 1, height: 2 })).toBe(true);
    expect(sameViewport({ width: 1, height: 2, insetTop: 24 }, { width: 1, height: 2 })).toBe(false);
    expect(sameViewport(null, { width: 1, height: 2 })).toBe(false);
    expect(sameViewport(null, null)).toBe(true);
  });

  it("legge i pixel dalle variabili CSS e scarta il resto", () => {
    const values: Record<string, string> = { top: "24px", right: "", bottom: "env(safe-area-inset-bottom)", left: "12.5px" };
    expect(readInsets((side) => values[side])).toEqual({ top: 24, right: 0, bottom: 0, left: 12.5 });
    expect(readInsets(() => undefined)).toEqual(NO_INSETS);
  });
});
