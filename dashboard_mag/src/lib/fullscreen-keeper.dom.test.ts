/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FullscreenKeeper } from "@/components/fullscreen-keeper";
import {
  exitedBySystem,
  FULLSCREEN_DECIDE_MS,
  FULLSCREEN_VISIBILITY_GRACE_MS,
  FULLSCREEN_WANTED_KEY,
  isFullscreenWanted,
  setFullscreenWanted,
} from "./fullscreen-keeper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("chi ha tolto lo schermo intero", () => {
  const base = { exitAt: 100_000, lastVisibilityChangeAt: null, hiddenWhileFullscreen: false, visibleNow: true };

  it("chi usa il tablet (nessun cambio di visibilità vicino) lo toglie: non si rimette", () => {
    expect(exitedBySystem(base)).toBe(false);
    expect(exitedBySystem({ ...base, lastVisibilityChangeAt: base.exitAt - 60_000 })).toBe(false);
    expect(exitedBySystem({ ...base, lastVisibilityChangeAt: base.exitAt + 60_000 })).toBe(false);
  });

  it("la pagina è andata in secondo piano mentre era a schermo intero: l'ha tolto il sistema", () => {
    expect(exitedBySystem({ ...base, hiddenWhileFullscreen: true })).toBe(true);
    expect(exitedBySystem({ ...base, hiddenWhileFullscreen: true, lastVisibilityChangeAt: base.exitAt - 600_000 })).toBe(true);
  });

  it("la pagina è nascosta adesso: l'ha tolto il sistema", () => {
    expect(exitedBySystem({ ...base, visibleNow: false })).toBe(true);
  });

  it("un cambio di visibilità subito prima o subito dopo la fine: l'ha tolto il sistema", () => {
    const grace = FULLSCREEN_VISIBILITY_GRACE_MS;
    expect(exitedBySystem({ ...base, lastVisibilityChangeAt: base.exitAt - 10 })).toBe(true);
    expect(exitedBySystem({ ...base, lastVisibilityChangeAt: base.exitAt + 300 })).toBe(true);
    expect(exitedBySystem({ ...base, lastVisibilityChangeAt: base.exitAt - grace })).toBe(true);
    expect(exitedBySystem({ ...base, lastVisibilityChangeAt: base.exitAt - grace - 1 })).toBe(false);
  });
});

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
  const settle = () => act(() => void vi.advanceTimersByTime(FULLSCREEN_DECIDE_MS + 50));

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

  it("chi usa il tablet lo toglie (gesto, tasto indietro): non si rimette e si dimentica", () => {
    setFullscreenWanted(true);
    mount();
    enterFullscreen();
    act(() => void vi.advanceTimersByTime(5 * 60_000));
    systemDrops();
    settle();
    expect(isFullscreenWanted()).toBe(false);
    tap();
    expect(request).not.toHaveBeenCalled();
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
