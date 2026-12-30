/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { usePresenceStore } from "@/stores/presence-store";
import { setPresenceAlerts, setPresenceMap } from "@/lib/device-settings";
import { PresenceAlerts } from "./presence-toasts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/lib/ui-click", () => ({ playUiClick: () => undefined }));

let box: HTMLDivElement;
let root: Root;
const send = (state: string) =>
  act(() =>
    useEntityStateStore.getState().setStates([
      {
        entity_id: "person.giulia",
        state,
        attributes: { friendly_name: "Giulia", latitude: 41.89, longitude: 12.49, source: "device_tracker.giulia" },
        last_changed: new Date().toISOString(),
      },
      { entity_id: "sensor.giulia_battery_level", state: "40", attributes: {} },
    ])
  );

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  usePresenceStore.setState({ known: {}, events: [], loaded: false, openEntityId: null });
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
  act(() => root.render(createElement(PresenceAlerts)));
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.useRealTimers();
});

describe("avviso di arrivo e uscita", () => {
  it("mostra l'avviso con la mappa, apre la scheda e poi sparisce", () => {
    send("not_home");
    expect(box.querySelector("[data-presence-toast]")).toBeNull();
    act(() => void vi.advanceTimersByTime(10 * 60_000));
    send("home");
    const toast = box.querySelector("[data-presence-toast]");
    expect(toast?.textContent).toContain("Giulia è rientrata");
    expect(toast?.querySelector("[data-presence-map] img")?.getAttribute("src")).toMatch(/^\/api\/map-tile\?z=15&x=\d+&y=\d+$/);
    act(() => toast?.querySelector("button")?.click());
    const sheet = box.querySelector("[data-person-sheet]");
    expect(sheet?.textContent).toContain("40%");
    expect(box.querySelector("[data-presence-toast]")).toBeNull();
    expect(usePresenceStore.getState().events).toHaveLength(1);
  });

  it("si toglie da solo ma resta nella campanella", () => {
    send("home");
    act(() => void vi.advanceTimersByTime(10 * 60_000));
    send("not_home");
    expect(box.textContent).toContain("Giulia è uscita");
    act(() => void vi.advanceTimersByTime(12_500));
    expect(box.querySelector("[data-presence-toast]")).toBeNull();
    expect(usePresenceStore.getState().events).toHaveLength(1);
  });

  it("si può spegnere tutto, o solo la mappa", () => {
    act(() => setPresenceMap(false));
    send("home");
    act(() => void vi.advanceTimersByTime(10 * 60_000));
    send("not_home");
    expect(box.querySelector("[data-presence-toast]")).not.toBeNull();
    expect(box.querySelector("[data-presence-map]")).toBeNull();
    act(() => setPresenceAlerts(false));
    expect(box.innerHTML).toBe("");
  });
});
