/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { findHass, openedInsideHa } from "./voice-ha";

const connection = { subscribeMessage: async () => () => {}, addEventListener: () => {}, removeEventListener: () => {} };

/** La pagina di Home Assistant con il riquadro della dashboard dentro `holder` (pannello o card), con o senza barra. */
function haPage(options: { bar?: boolean; holder?: string; home?: boolean; hass?: boolean } = {}): Window {
  const { bar = false, holder = "ha-panel-app", home = true, hass = true } = options;
  const top = document.createElement(home ? "home-assistant" : "div");
  if (hass) (top as unknown as { hass: unknown }).hass = { connection, states: {} };
  document.body.appendChild(top);
  const panel = document.createElement(holder);
  top.attachShadow({ mode: "open" }).appendChild(panel);
  const root = panel.attachShadow({ mode: "open" });
  if (bar) {
    const header = document.createElement("div");
    header.className = "header";
    root.appendChild(header);
  }
  const frame = document.createElement("iframe");
  root.appendChild(frame);
  return { frameElement: frame } as unknown as Window;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("dashboard aperta dentro Home Assistant", () => {
  it("schermo largo con il menu laterale aperto: Home Assistant non disegna la barra, ma siamo dentro", () => {
    const win = haPage({ bar: false });
    expect(openedInsideHa(win)).toBe(true);
    expect(findHass(win)).not.toBeNull();
  });

  it("schermo stretto (con la barra) e plancia con la card", () => {
    expect(openedInsideHa(haPage({ bar: true }))).toBe(true);
    document.body.innerHTML = "";
    expect(openedInsideHa(haPage({ holder: "dashboard-mag-card" }))).toBe(true);
  });

  it("vale anche se Home Assistant non ha ancora finito di caricarsi", () => {
    const win = haPage({ hass: false });
    expect(openedInsideHa(win)).toBe(true);
    expect(findHass(win)).toBeNull();
  });

  it("aperta da sola, dentro un'altra pagina o dentro un altro sito: no", () => {
    expect(openedInsideHa({ frameElement: null } as unknown as Window)).toBe(false);
    expect(openedInsideHa(haPage({ home: false }))).toBe(false);
    const other = Object.defineProperty({}, "frameElement", {
      get() {
        throw new Error("SecurityError");
      },
    }) as Window;
    expect(openedInsideHa(other)).toBe(false);
  });
});
