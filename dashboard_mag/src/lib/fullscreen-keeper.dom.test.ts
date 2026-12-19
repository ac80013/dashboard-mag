/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FullscreenKeeper } from "@/components/fullscreen-keeper";
import {
  FULLSCREEN_WANTED_KEY,
  isFullscreenWanted,
  setFullscreenWanted,
} from "./fullscreen-keeper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("schermo intero voluto, ricordato per questo dispositivo", () => {
  afterEach(() => window.localStorage.clear());

  it("si ricorda e si dimentica", () => {
    expect(isFullscreenWanted()).toBe(false);
    setFullscreenWanted(true);
    expect(window.localStorage.getItem(FULLSCREEN_WANTED_KEY)).toBe("1");
    expect(isFullscreenWanted()).toBe(true);
    setFullscreenWanted(false);
    expect(window.localStorage.getItem(FULLSCREEN_WANTED_KEY)).toBeNull();
    expect(isFullscreenWanted()).toBe(false);
  });
});

describe("rientro nell'app: lo schermo intero torna al primo tocco", () => {
  let container: HTMLDivElement;
  let root: Root;
  let fullscreenElement: Element | null;
  let visibility: "visible" | "hidden";
  let request: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T18:00:00Z"));
    fullscreenElement = null;
    visibility = "visible";
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => true });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
    request = vi.fn(async () => {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: request });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    window.localStorage.clear();
    Reflect.deleteProperty(document, "fullscreenEnabled");
    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(document, "visibilityState");
    Reflect.deleteProperty(document.documentElement, "requestFullscreen");
    document.body.innerHTML = "";
  });

  const mount = () => act(() => root.render(createElement(FullscreenKeeper)));
  const tap = () => act(() => void window.dispatchEvent(new Event("pointerup")));
  const enterFullscreen = () => {
    fullscreenElement = document.documentElement;
    act(() => void document.dispatchEvent(new Event("fullscreenchange")));
  };
  const systemDrops = () => {
    fullscreenElement = null;
    act(() => void document.dispatchEvent(new Event("fullscreenchange")));
  };
  const hide = () => {
    visibility = "hidden";
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
  };
  const show = () => {
    visibility = "visible";
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
  };
  const settle = () => act(() => void vi.advanceTimersByTime(1000));

  it("il sistema lo toglie mentre l'app va in secondo piano (prima nasconde, poi toglie): al primo tocco torna", () => {
    setFullscreenWanted(true);
    mount();
    // La pagina si apre a schermo intero voluto ma non attivo: il primo tocco lo entra
    enterFullscreen();
    hide();
    systemDrops();
    settle();
    show();
    expect(isFullscreenWanted()).toBe(true);
    expect(request).not.toHaveBeenCalled();
    tap();
    expect(request).toHaveBeenCalledTimes(1);
    expect(fullscreenElement).toBe(document.documentElement);
    // Dopo il rientro non resta in ascolto: un altro tocco non lo richiede
    tap();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("il sistema lo toglie prima di nascondere la pagina: al primo tocco torna", () => {
    setFullscreenWanted(true);
    mount();
    enterFullscreen();
    systemDrops();
    hide();
    settle();
    show();
    expect(isFullscreenWanted()).toBe(true);
    tap();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("la pagina si sveglia dopo molto tempo e gli eventi arrivano insieme: al primo tocco torna", () => {
    setFullscreenWanted(true);
    mount();
    enterFullscreen();
    // Niente evento «nascosta» (la pagina era congelata): al risveglio arrivano uno dopo l'altro
    act(() => void vi.advanceTimersByTime(10 * 60_000));
    show();
    systemDrops();
    settle();
    expect(isFullscreenWanted()).toBe(true);
    tap();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("lo schermo intero finisce da solo (cambio pagina, impostazioni): al primo tocco torna, la volontà resta", () => {
    setFullscreenWanted(true);
    mount();
    enterFullscreen();
    act(() => void vi.advanceTimersByTime(5 * 60_000));
    systemDrops();
    settle();
    expect(isFullscreenWanted()).toBe(true);
    tap();
    expect(request).toHaveBeenCalledTimes(1);
    expect(fullscreenElement).toBe(document.documentElement);
  });

  it("se il tocco è ancora valido per il browser, lo rimette subito senza aspettare un altro tocco", async () => {
    Object.defineProperty(navigator, "userActivation", { configurable: true, value: { isActive: true } });
    setFullscreenWanted(true);
    mount();
    enterFullscreen();
    systemDrops();
    await act(async () => {
      await Promise.resolve();
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(fullscreenElement).toBe(document.documentElement);
    Reflect.deleteProperty(navigator, "userActivation");
  });

  it("«Esci dallo schermo intero» (si dimentica prima di uscire): non si rimette", () => {
    setFullscreenWanted(true);
    mount();
    enterFullscreen();
    setFullscreenWanted(false);
    systemDrops();
    settle();
    tap();
    expect(request).not.toHaveBeenCalled();
  });

  it("pagina ricaricata (il sistema ha chiuso la vista): se era voluto, il primo tocco lo rimette", () => {
    setFullscreenWanted(true);
    mount();
    expect(request).not.toHaveBeenCalled();
    tap();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("se non era voluto, i tocchi non fanno niente", () => {
    mount();
    tap();
    act(() => void window.dispatchEvent(new Event("click")));
    act(() => void window.dispatchEvent(new Event("touchend")));
    expect(request).not.toHaveBeenCalled();
  });

  it("un tocco che il browser non accetta lascia in attesa del prossimo", async () => {
    setFullscreenWanted(true);
    request.mockImplementationOnce(async () => {
      throw new Error("Permission denied");
    });
    mount();
    tap();
    await act(async () => {
      await Promise.resolve();
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(isFullscreenWanted()).toBe(true);
    tap();
    expect(request).toHaveBeenCalledTimes(2);
    expect(fullscreenElement).toBe(document.documentElement);
  });

  it("già a schermo intero: nessun tocco lo richiede", () => {
    setFullscreenWanted(true);
    fullscreenElement = document.documentElement;
    mount();
    tap();
    expect(request).not.toHaveBeenCalled();
  });

  it("senza schermo intero nel browser (iPhone) non fa niente", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => false });
    setFullscreenWanted(true);
    mount();
    tap();
    expect(request).not.toHaveBeenCalled();
  });

  it("smontato non lascia ascoltatori", () => {
    setFullscreenWanted(true);
    mount();
    act(() => root.unmount());
    root = createRoot(container);
    tap();
    expect(request).not.toHaveBeenCalled();
  });
});
