/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HaChromeController } from "@/components/ha-chrome-controller";
import {
  findHaPanel,
  HA_CHROME_CSS,
  HA_CHROME_STYLE_ID,
  isCompanionApp,
  openHaMenu,
  resolveHideHaBar,
  HA_DOCKED_SIDEBAR_KEY,
  HA_SIDEBAR_PREV_KEY,
  setHaBarHidden,
  setHaSidebarHidden,
} from "./ha-chrome";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;


const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Home Assistant/2026.11.1-full (Build: 6)";
const IOS = "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 HomeAssistant/2026.11.0 (io.robbie.HomeAssistant)";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36";

/** La pagina di Home Assistant: un elemento con la sua radice (shadow) che contiene la barra e il riquadro. */
function haFixture(options: { header?: boolean; between?: boolean } = {}) {
  const { header = true, between = false } = options;
  // La pagina resta fuori dal documento: così i riquadri della prova non cercano di caricare niente.
  const page = document.createElement("div");
  const host = document.createElement("ha-panel-app");
  page.appendChild(host);
  const root = host.attachShadow({ mode: "open" });
  const bar = document.createElement("div");
  bar.className = "header";
  if (header) root.appendChild(bar);
  if (between) root.appendChild(document.createElement("div"));
  const frame = document.createElement("iframe");
  root.appendChild(frame);
  const win = { frameElement: frame, document, CustomEvent, localStorage: window.localStorage } as unknown as Window;
  return { page, host, root, bar, frame, win };
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("app di Home Assistant e scelta della barra", () => {
  it("riconosce l'app per Android e per iOS, non un browser", () => {
    expect(isCompanionApp(ANDROID)).toBe(true);
    expect(isCompanionApp(IOS)).toBe(true);
    expect(isCompanionApp(DESKTOP)).toBe(false);
    expect(isCompanionApp("")).toBe(false);
    // Un indirizzo che contiene il nome non è l'app
    expect(isCompanionApp("Mozilla/5.0 homeassistant.local")).toBe(false);
  });

  it("senza una scelta la barra si nasconde solo nell'app; la scelta vale sempre", () => {
    expect(resolveHideHaBar(null, ANDROID)).toBe(true);
    expect(resolveHideHaBar(null, IOS)).toBe(true);
    expect(resolveHideHaBar(null, DESKTOP)).toBe(false);
    expect(resolveHideHaBar("on", DESKTOP)).toBe(true);
    expect(resolveHideHaBar("off", ANDROID)).toBe(false);
    expect(resolveHideHaBar("qualcosa", ANDROID)).toBe(true);
  });
});

describe("pagina di Home Assistant che contiene la dashboard", () => {
  it("la trova quando il riquadro sta subito dopo la barra", () => {
    const { win, root, host, frame } = haFixture();
    const panel = findHaPanel(win);
    expect(panel?.root).toBe(root);
    expect(panel?.host).toBe(host);
    expect(panel?.frame).toBe(frame);
  });

  it("non la trova fuori da un riquadro, senza barra o con la struttura cambiata", () => {
    expect(findHaPanel({ frameElement: null } as unknown as Window)).toBeNull();
    // Riquadro nella pagina normale (non in una radice shadow)
    const loose = document.createElement("iframe");
    document.createElement("div").appendChild(loose);
    expect(findHaPanel({ frameElement: loose } as unknown as Window)).toBeNull();
    // Senza barra
    expect(findHaPanel(haFixture({ header: false }).win)).toBeNull();
    // Barra e riquadro non vicini: non si tocca niente
    expect(findHaPanel(haFixture({ between: true }).win)).toBeNull();
  });

  it("se l'accesso alla pagina contenitore fallisce, risponde null senza errori", () => {
    const win = {
      get frameElement(): never {
        throw new Error("cross-origin");
      },
    } as unknown as Window;
    expect(findHaPanel(win)).toBeNull();
    expect(setHaBarHidden(true, win)).toBe(false);
    expect(openHaMenu(win)).toBe(false);
  });
});

describe("nascondere la barra", () => {
  it("aggiunge una sola regola di stile e la toglie quando si rimostra", () => {
    const { win, root } = haFixture();
    expect(setHaBarHidden(true, win)).toBe(true);
    const style = root.getElementById(HA_CHROME_STYLE_ID);
    expect(style?.textContent).toBe(HA_CHROME_CSS);
    // Ripetere non la raddoppia
    setHaBarHidden(true, win);
    setHaBarHidden(true, win);
    expect(root.querySelectorAll(`#${HA_CHROME_STYLE_ID}`)).toHaveLength(1);
    expect(setHaBarHidden(false, win)).toBe(true);
    expect(root.getElementById(HA_CHROME_STYLE_ID)).toBeNull();
    // Rimostrare quando non c'è niente non è un errore
    expect(setHaBarHidden(false, win)).toBe(true);
  });

  it("la regola nasconde la barra e dà tutta l'altezza al riquadro", () => {
    expect(HA_CHROME_CSS).toContain(".header{display:none!important}");
    expect(HA_CHROME_CSS).toContain(".header+iframe{height:100%!important");
    expect(HA_CHROME_CSS).toContain("padding-top:var(--safe-area-inset-top,0px)!important");
  });

  it("fuori da Home Assistant non fa niente e lo dice", () => {
    expect(setHaBarHidden(true, { frameElement: null, document } as unknown as Window)).toBe(false);
    expect(document.querySelector(`#${HA_CHROME_STYLE_ID}`)).toBeNull();
  });
});

describe("menu di Home Assistant", () => {
  it("manda l'evento che apre il menu, e arriva fino in cima alla pagina", () => {
    const { win, host, page } = haFixture();
    const heard = vi.fn();
    page.addEventListener("hass-toggle-menu", heard);
    const onHost = vi.fn();
    host.addEventListener("hass-toggle-menu", onHost);
    expect(openHaMenu(win)).toBe(true);
    expect(onHost).toHaveBeenCalledTimes(1);
    // composed + bubbles: oltre la radice shadow, fino alla pagina che la contiene
    expect(heard).toHaveBeenCalledTimes(1);
    const event = heard.mock.calls[0][0] as Event;
    expect(event.bubbles).toBe(true);
    expect(event.composed).toBe(true);
  });

  it("fuori da una pagina con barra usa il riquadro stesso, e senza riquadro non fa niente", () => {
    const loose = document.createElement("iframe");
    document.createElement("div").appendChild(loose);
    const heard = vi.fn();
    loose.addEventListener("hass-toggle-menu", heard);
    expect(openHaMenu({ frameElement: loose, CustomEvent } as unknown as Window)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(openHaMenu({ frameElement: null, CustomEvent } as unknown as Window)).toBe(false);
  });
});

describe("barra laterale di Home Assistant", () => {
  function listen(fixture: ReturnType<typeof haFixture>) {
    const docks: string[] = [];
    fixture.page.addEventListener("hass-dock-sidebar", (ev) => {
      docks.push((ev as CustomEvent<{ dock: string }>).detail.dock);
      window.localStorage.setItem(HA_DOCKED_SIDEBAR_KEY, JSON.stringify((ev as CustomEvent<{ dock: string }>).detail.dock));
    });
    return docks;
  }

  it("la nasconde una volta sola e si ricorda com'era", () => {
    const fixture = haFixture();
    const docks = listen(fixture);
    window.localStorage.setItem(HA_DOCKED_SIDEBAR_KEY, JSON.stringify("docked"));
    expect(setHaSidebarHidden(true, fixture.win)).toBe(true);
    expect(setHaSidebarHidden(true, fixture.win)).toBe(true);
    expect(docks).toEqual(["always_hidden"]);
    expect(window.localStorage.getItem(HA_SIDEBAR_PREV_KEY)).toBe("docked");
    // Tornando indietro la rimette com'era
    expect(setHaSidebarHidden(false, fixture.win)).toBe(true);
    expect(docks).toEqual(["always_hidden", "docked"]);
    expect(window.localStorage.getItem(HA_SIDEBAR_PREV_KEY)).toBeNull();
  });

  it("se era già nascosta dal profilo di Home Assistant non la tocca, né ora né dopo", () => {
    const fixture = haFixture();
    const docks = listen(fixture);
    window.localStorage.setItem(HA_DOCKED_SIDEBAR_KEY, JSON.stringify("always_hidden"));
    setHaSidebarHidden(true, fixture.win);
    setHaSidebarHidden(false, fixture.win);
    expect(docks).toEqual([]);
  });

  it("se l'hai cambiata tu dopo, non la rimette a forza", () => {
    const fixture = haFixture();
    const docks = listen(fixture);
    setHaSidebarHidden(true, fixture.win);
    window.localStorage.setItem(HA_DOCKED_SIDEBAR_KEY, JSON.stringify("docked"));
    setHaSidebarHidden(false, fixture.win);
    expect(docks).toEqual(["always_hidden"]);
    expect(window.localStorage.getItem(HA_SIDEBAR_PREV_KEY)).toBeNull();
  });

  it("senza scelta precedente la rimette fissa; fuori da Home Assistant non fa niente", () => {
    const fixture = haFixture();
    const docks = listen(fixture);
    setHaSidebarHidden(true, fixture.win);
    setHaSidebarHidden(false, fixture.win);
    expect(docks).toEqual(["always_hidden", "docked"]);
    expect(setHaSidebarHidden(true, { frameElement: null, CustomEvent, localStorage: window.localStorage } as unknown as Window)).toBe(false);
  });
});

describe("controllo che applica l'impostazione", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    Reflect.deleteProperty(window, "frameElement");
  });

  function embed(win: ReturnType<typeof haFixture>) {
    Object.defineProperty(window, "frameElement", { configurable: true, get: () => win.frame });
  }

  it("dentro l'app di Home Assistant nasconde la barra da sola e al ritorno la ricontrolla", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const fixture = haFixture();
    embed(fixture);
    act(() => root.render(createElement(HaChromeController)));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).not.toBeNull();
    // Se la regola sparisce (la pagina di Home Assistant si ridisegna) torna al rientro nell'app
    fixture.root.getElementById(HA_CHROME_STYLE_ID)?.remove();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).not.toBeNull();
  });

  it("se Home Assistant si ridisegna e perde la regola, entro pochi secondi torna da sola", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const fixture = haFixture();
    embed(fixture);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    act(() => root.render(createElement(HaChromeController)));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).not.toBeNull();
    fixture.root.getElementById(HA_CHROME_STYLE_ID)?.remove();
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).not.toBeNull();
  });

  it("dentro l'app nasconde anche la barra laterale di Home Assistant", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const fixture = haFixture();
    embed(fixture);
    const docks: string[] = [];
    fixture.page.addEventListener("hass-dock-sidebar", (ev) => {
      docks.push((ev as CustomEvent<{ dock: string }>).detail.dock);
    });
    act(() => root.render(createElement(HaChromeController)));
    expect(docks).toEqual(["always_hidden"]);
  });

  it("in un browser la barra resta, salvo scelta di questo dispositivo", async () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(DESKTOP);
    const fixture = haFixture();
    embed(fixture);
    act(() => root.render(createElement(HaChromeController)));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).toBeNull();
    const { setHideHaBar, resetHideHaBar } = await import("./device-settings");
    act(() => setHideHaBar(true));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).not.toBeNull();
    act(() => setHideHaBar(false));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).toBeNull();
    // Senza più una scelta torna al comportamento di partenza
    act(() => resetHideHaBar());
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).toBeNull();
  });

  it("nell'app, «mostra» vince sul comportamento di partenza", async () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const fixture = haFixture();
    embed(fixture);
    const { setHideHaBar } = await import("./device-settings");
    act(() => setHideHaBar(false));
    act(() => root.render(createElement(HaChromeController)));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).toBeNull();
  });

  it("riprova per qualche secondo se la pagina di Home Assistant non è ancora pronta", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const fixture = haFixture({ header: false });
    embed(fixture);
    act(() => root.render(createElement(HaChromeController)));
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).toBeNull();
    // La barra compare più tardi, prima del riquadro
    fixture.root.insertBefore(fixture.bar, fixture.frame);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(fixture.root.getElementById(HA_CHROME_STYLE_ID)).not.toBeNull();
  });

  it("pagina aperta da sola (nessun riquadro): non fa niente e non resta a riprovare", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const spy = vi.spyOn(window, "setTimeout");
    act(() => root.render(createElement(HaChromeController)));
    expect(document.querySelector(`#${HA_CHROME_STYLE_ID}`)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});
