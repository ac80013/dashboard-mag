/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenViewport } from "@/components/screen-stage";
import type { Viewport } from "@/lib/screen-stage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let seen: Viewport | null = null;

function Probe() {
  seen = useScreenViewport();
  return null;
}

function setWindow(width: number, height: number, outerWidth = width) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  // A schermo intero la finestra del browser è grande come la finestra della pagina (senza zoom)
  Object.defineProperty(window, "outerWidth", { configurable: true, value: outerWidth });
}

function setScreen(width: number, height: number) {
  Object.defineProperty(window, "screen", { configurable: true, value: { width, height } });
}

describe("misura dello schermo nella tela", () => {
  let container: HTMLDivElement;
  let root: Root;
  const frame = document.createElement("iframe");
  const hostPage = document.createElement("div");

  beforeEach(() => {
    vi.useFakeTimers();
    seen = null;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    setWindow(1280, 744);
    setScreen(1280, 800);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
    Reflect.deleteProperty(window, "frameElement");
    Reflect.deleteProperty(window, "innerWidth");
    Reflect.deleteProperty(window, "innerHeight");
    Reflect.deleteProperty(window, "outerWidth");
    Reflect.deleteProperty(window, "screen");
  });

  function embedAsHaCard(hostStyle: Record<string, string> = {}) {
    hostPage.appendChild(frame);
    // Il riquadro sta nella pagina di Home Assistant: le sue variabili CSS le legge il documento che lo contiene.
    Object.defineProperty(window, "frameElement", { configurable: true, get: () => frame });
    const hostDoc = frame.ownerDocument;
    vi.spyOn(hostDoc.defaultView as Window, "getComputedStyle").mockImplementation(
      () => ({ getPropertyValue: (name: string) => hostStyle[name] ?? "" }) as unknown as CSSStyleDeclaration
    );
  }

  it("legge la finestra al primo disegno e di nuovo quando cambia", () => {
    act(() => root.render(createElement(Probe)));
    expect(seen).toEqual({ width: 1280, height: 744 });
    setWindow(1280, 800);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(seen).toEqual({ width: 1280, height: 800 });
  });

  it("rimisura anche quando lo schermo intero cambia senza «resize»", () => {
    act(() => root.render(createElement(Probe)));
    expect(seen).toEqual({ width: 1280, height: 744 });
    // La finestra cambia misura ma nessun «resize» arriva: lo schermo intero la fa rileggere, anche più tardi.
    setWindow(1280, 800);
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
      vi.advanceTimersByTime(2000);
    });
    expect(seen).toEqual({ width: 1280, height: 800 });
  });

  it("la finestra che l'app Android fa più alta dello schermo viene riportata alla misura dello schermo", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36 Home Assistant/2026.12.0-full"
    );
    embedAsHaCard();
    // Il riquadro è a schermo intero: lo dice il documento
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => document.documentElement });
    setWindow(1280, 856);
    act(() => root.render(createElement(Probe)));
    expect(seen).toEqual({ width: 1280, height: 800 });
    Reflect.deleteProperty(document, "fullscreenElement");
  });

  it("sul computer una finestra più grande dello schermo (pagina rimpicciolita) resta com'è", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"
    );
    embedAsHaCard();
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => document.documentElement });
    // Zoom 80%: la finestra della pagina è 2400 pixel di pagina, la finestra del browser 1920
    setWindow(2400, 1350, 1920);
    setScreen(1920, 1080);
    act(() => root.render(createElement(Probe)));
    expect(seen).toEqual({ width: 2400, height: 1350 });
    Reflect.deleteProperty(document, "fullscreenElement");
  });

  it("le barre di Android sopra lo schermo intero spostano e accorciano la tela", () => {
    embedAsHaCard({ "--safe-area-inset-top": "24px", "--safe-area-inset-bottom": "48px" });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => document.documentElement });
    setWindow(1280, 800);
    act(() => root.render(createElement(Probe)));
    expect(seen).toEqual({ width: 1280, height: 728, insetTop: 24 });
    Reflect.deleteProperty(document, "fullscreenElement");
  });

  it("fuori dallo schermo intero la misura è sempre la finestra, anche dentro Home Assistant", () => {
    embedAsHaCard({ "--safe-area-inset-top": "24px", "--safe-area-inset-bottom": "48px" });
    setWindow(1280, 856);
    act(() => root.render(createElement(Probe)));
    expect(seen).toEqual({ width: 1280, height: 856 });
  });

  it("mentre si scrive e la larghezza non cambia la misura resta quella", () => {
    act(() => root.render(createElement(Probe)));
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    setWindow(1280, 400);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(seen).toEqual({ width: 1280, height: 744 });
    input.blur();
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(seen).toEqual({ width: 1280, height: 400 });
  });
});
