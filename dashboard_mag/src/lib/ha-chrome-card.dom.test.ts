/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HaChromeController } from "@/components/ha-chrome-controller";
import {
  findHaCard,
  findHaPanel,
  HA_CARD_FIT_STYLE_ID,
  HA_KIOSK_CSS,
  HA_KIOSK_STYLE_ID,
  haCardFitCss,
  insideHa,
  openHaMenu,
  setHaBarHidden,
} from "./ha-chrome";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Home Assistant/2026.12.0-full (Build: 6)";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36";

/**
 * La plancia di Home Assistant con la card: pagina (hui-root) → vista → riquadro della card → card → iframe,
 * ognuno con la sua radice shadow, come nella pagina vera.
 */
function cardFixture(options: { withRoot?: boolean } = {}) {
  const { withRoot = true } = options;
  const page = document.createElement("div");
  const huiRoot = document.createElement(withRoot ? "hui-root" : "hui-other");
  page.appendChild(huiRoot);
  const rootShadow = huiRoot.attachShadow({ mode: "open" });
  const view = document.createElement("hui-view");
  rootShadow.appendChild(view);
  const viewShadow = view.attachShadow({ mode: "open" });
  const huiCard = document.createElement("hui-card");
  viewShadow.appendChild(huiCard);
  const huiCardShadow = huiCard.attachShadow({ mode: "open" });
  const card = document.createElement("dashboard-mag-card");
  huiCardShadow.appendChild(card);
  const cardShadow = card.attachShadow({ mode: "open" });
  const frame = document.createElement("iframe");
  frame.className = "frame";
  cardShadow.appendChild(frame);
  const win = { frameElement: frame, document, CustomEvent } as unknown as Window;
  return { page, huiRoot, rootShadow, card, cardShadow, frame, win };
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("plancia con la card Dashboard MAG", () => {
  it("trova la card e la pagina della plancia, attraverso le radici in mezzo", () => {
    const f = cardFixture();
    const found = findHaCard(f.win);
    expect(found?.frame).toBe(f.frame);
    expect(found?.frameRoot).toBe(f.cardShadow);
    expect(found?.card).toBe(f.card);
    expect(found?.pageRoot).toBe(f.rootShadow);
  });

  it("senza la pagina della plancia trova comunque la card", () => {
    const f = cardFixture({ withRoot: false });
    const found = findHaCard(f.win);
    expect(found?.card).toBe(f.card);
    expect(found?.pageRoot).toBeNull();
  });

  it("non scambia per una card il pannello dell'add-on, la pagina da sola o un errore di accesso", () => {
    // Pannello dell'add-on: barra e riquadro vicini, host diverso da dashboard-mag-card
    const panelHost = document.createElement("ha-panel-app");
    const panelRoot = panelHost.attachShadow({ mode: "open" });
    const bar = document.createElement("div");
    bar.className = "header";
    const panelFrame = document.createElement("iframe");
    panelRoot.append(bar, panelFrame);
    const panelWin = { frameElement: panelFrame, document, CustomEvent } as unknown as Window;
    expect(findHaCard(panelWin)).toBeNull();
    expect(findHaPanel(panelWin)).not.toBeNull();
    expect(insideHa(panelWin)).toBe(true);

    expect(findHaCard({ frameElement: null } as unknown as Window)).toBeNull();
    const loose = document.createElement("iframe");
    document.createElement("div").appendChild(loose);
    expect(findHaCard({ frameElement: loose } as unknown as Window)).toBeNull();
    expect(insideHa({ frameElement: loose } as unknown as Window)).toBe(false);
    const broken = {
      get frameElement(): never {
        throw new Error("cross-origin");
      },
    } as unknown as Window;
    expect(findHaCard(broken)).toBeNull();
    expect(insideHa(broken)).toBe(false);
    expect(insideHa(cardFixture().win)).toBe(true);
  });

  it("con la barra visibile il riquadro è alto lo schermo meno la barra e le fasce di sistema", () => {
    const f = cardFixture();
    expect(setHaBarHidden(false, f.win)).toBe(true);
    const fit = f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID);
    expect(fit?.textContent).toBe(haCardFitCss(false));
    expect(fit?.textContent).toContain("100dvh - var(--header-height,56px) - var(--safe-area-inset-top,0px) - var(--safe-area-inset-bottom,0px)");
    expect(f.rootShadow.getElementById(HA_KIOSK_STYLE_ID)).toBeNull();
  });

  it("nascondendo la barra la pagina lascia solo la fascia di stato e il riquadro prende il posto", () => {
    const f = cardFixture();
    expect(setHaBarHidden(true, f.win)).toBe(true);
    const kiosk = f.rootShadow.getElementById(HA_KIOSK_STYLE_ID);
    expect(kiosk?.textContent).toBe(HA_KIOSK_CSS);
    expect(HA_KIOSK_CSS).toContain(".header{display:none!important}");
    expect(HA_KIOSK_CSS).toContain("padding-top:var(--safe-area-inset-top,0px)!important");
    const fit = f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID);
    expect(fit?.textContent).toBe(haCardFitCss(true));
    expect(fit?.textContent).not.toContain("--header-height");
  });

  it("si può cambiare idea: la barra torna e le regole non si raddoppiano", () => {
    const f = cardFixture();
    setHaBarHidden(true, f.win);
    setHaBarHidden(true, f.win);
    expect(f.rootShadow.querySelectorAll(`#${HA_KIOSK_STYLE_ID}`)).toHaveLength(1);
    expect(f.cardShadow.querySelectorAll(`#${HA_CARD_FIT_STYLE_ID}`)).toHaveLength(1);
    setHaBarHidden(false, f.win);
    expect(f.rootShadow.getElementById(HA_KIOSK_STYLE_ID)).toBeNull();
    expect(f.cardShadow.querySelectorAll(`#${HA_CARD_FIT_STYLE_ID}`)).toHaveLength(1);
    expect(f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID)?.textContent).toBe(haCardFitCss(false));
  });

  it("se la pagina della plancia non si trova non toglie spazio al riquadro per una barra che resta", () => {
    const f = cardFixture({ withRoot: false });
    expect(setHaBarHidden(true, f.win)).toBe(true);
    expect(f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID)?.textContent).toBe(haCardFitCss(false));
  });

  it("il menu di Home Assistant si apre anche dalla card", () => {
    const f = cardFixture();
    const heard = vi.fn();
    f.page.addEventListener("hass-toggle-menu", heard);
    expect(openHaMenu(f.win)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("controllo nella plancia con la card", () => {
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

  function embed(f: ReturnType<typeof cardFixture>) {
    Object.defineProperty(window, "frameElement", { configurable: true, get: () => f.frame });
  }

  it("nell'app di Home Assistant toglie la barra e adatta il riquadro", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const f = cardFixture();
    embed(f);
    act(() => root.render(createElement(HaChromeController)));
    expect(f.rootShadow.getElementById(HA_KIOSK_STYLE_ID)).not.toBeNull();
    expect(f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID)?.textContent).toBe(haCardFitCss(true));
  });

  it("in un browser la barra resta ma il riquadro ha comunque l'altezza giusta", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(DESKTOP);
    const f = cardFixture();
    embed(f);
    act(() => root.render(createElement(HaChromeController)));
    expect(f.rootShadow.getElementById(HA_KIOSK_STYLE_ID)).toBeNull();
    expect(f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID)?.textContent).toBe(haCardFitCss(false));
  });

  it("se la regola sparisce (la card si ridisegna) torna al rientro nell'app", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const f = cardFixture();
    embed(f);
    act(() => root.render(createElement(HaChromeController)));
    f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID)?.remove();
    f.rootShadow.getElementById(HA_KIOSK_STYLE_ID)?.remove();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(f.cardShadow.getElementById(HA_CARD_FIT_STYLE_ID)).not.toBeNull();
    expect(f.rootShadow.getElementById(HA_KIOSK_STYLE_ID)).not.toBeNull();
  });
});
