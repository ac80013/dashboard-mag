/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoomCardWidget } from "@/components/widgets/room-card-widget";
import { useEntityStateStore, type EntityState } from "@/stores/entity-state-store";
import { useLanguageStore } from "@/stores/language-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Il suono del tocco usa Web Audio: qui non serve.
vi.mock("@/lib/ui-click", () => ({ playUiClick: vi.fn() }));

const COVER = "cover.finestra_cucina";

function cover(state: string, attributes: Record<string, unknown> = {}): EntityState {
  return { entity_id: COVER, state, attributes };
}

function serviceBodies(): Record<string, unknown>[] {
  return (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls
    .map((call) => {
      const init = call[1] as RequestInit | undefined;
      if (typeof init?.body !== "string") return null;
      return JSON.parse(init.body) as Record<string, unknown>;
    })
    .filter((body): body is Record<string, unknown> => body != null);
}

describe("RoomCardWidget: pulsante tapparella", () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;

  function render(props: Record<string, unknown> = {}) {
    act(() => {
      root!.render(
        createElement(RoomCardWidget, {
          id: "room-1",
          type: "room_card",
          title: "Cucina",
          entity_id: "",
          cover_entity_id: COVER,
          ...props,
        } as never)
      );
    });
  }

  const coverButton = () => host!.querySelector<HTMLButtonElement>("button[aria-label='Controlla tapparella']");
  const dialog = () => document.body.querySelector<HTMLElement>("[role='dialog']");
  const popupButton = (label: string) =>
    [...document.body.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")].find(
      (b) => b.textContent?.trim() === label
    ) ?? null;

  beforeEach(() => {
    useLanguageStore.setState({ language: "it", ready: true });
    useEntityStateStore.setState({ states: {}, updatedAt: null, error: null, optimisticLockUntil: {} });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => [] }))
    );
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("senza tapparella scelta non mostra il pulsante", () => {
    render({ cover_entity_id: undefined, light_entity_id: "light.cucina" });
    expect(coverButton()).toBeNull();
  });

  it("il pulsante è giallo se la tapparella è aperta, grigio se chiusa, pulsa mentre si muove", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100 })]);
    render();
    expect(coverButton()?.className).toContain("FFD41D");
    expect(coverButton()?.className).not.toContain("animate-pulse");

    act(() => useEntityStateStore.getState().setStates([cover("closed", { current_position: 0 })]));
    expect(coverButton()?.className).not.toContain("FFD41D");

    act(() => useEntityStateStore.getState().setStates([cover("closing", { current_position: 40 })]));
    expect(coverButton()?.className).toContain("animate-pulse");
  });

  it("il tocco apre il popup della tapparella e non manda nessun comando", async () => {
    useEntityStateStore
      .getState()
      .setStates([cover("open", { current_position: 100, supported_features: 15, friendly_name: "Finestra Cucina" })]);
    render();
    expect(dialog()).toBeNull();
    await act(async () => {
      coverButton()!.click();
    });
    expect(dialog()?.textContent).toContain("Finestra Cucina");
    expect(popupButton("Su")).not.toBeNull();
    expect(popupButton("Stop")).not.toBeNull();
    expect(popupButton("Giù")).not.toBeNull();
    expect(serviceBodies()).toHaveLength(0);
  });

  it("senza nome in Home Assistant il popup porta il nome della stanza", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render({ title: "Cucina" });
    await act(async () => {
      coverButton()!.click();
    });
    expect(dialog()?.querySelector("h3")?.textContent).toBe("Cucina");
  });

  it("dal popup si comanda la tapparella", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    await act(async () => {
      popupButton("Giù")!.click();
    });
    expect(serviceBodies()).toEqual([{ entity_id: COVER, domain: "cover", service: "close_cover" }]);
  });

  it("il popup si chiude con lo sfondo", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    expect(dialog()).not.toBeNull();
    act(() => document.body.querySelector<HTMLButtonElement>("button[aria-label='Chiudi finestra']")!.click());
    expect(dialog()).toBeNull();
  });

  it("il tocco sul pulsante e sul popup non apre la pagina della stanza", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    const onCardClick = vi.fn();
    render({ onCardClick });
    await act(async () => {
      coverButton()!.click();
    });
    await act(async () => {
      popupButton("Stop")!.click();
    });
    act(() => dialog()!.click());
    act(() => document.body.querySelector<HTMLButtonElement>("button[aria-label='Chiudi finestra']")!.click());
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it("tapparella non raggiungibile: il popup si apre ma i tasti sono disattivati", async () => {
    useEntityStateStore.getState().setStates([cover("unavailable", { supported_features: 15 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    expect(dialog()?.textContent).toContain("Non disponibile");
    expect(popupButton("Giù")?.disabled).toBe(true);
    await act(async () => {
      popupButton("Giù")!.click();
    });
    expect(serviceBodies()).toHaveLength(0);
  });

  it("il pulsante della luce accende e spegne come prima", async () => {
    useEntityStateStore
      .getState()
      .setStates([{ entity_id: "light.cucina", state: "off", attributes: {} }, cover("open", { current_position: 100 })]);
    render({ light_entity_id: "light.cucina" });
    await act(async () => {
      host!.querySelector<HTMLButtonElement>("button[aria-label='Accendi la luce']")!.click();
    });
    expect(serviceBodies()).toEqual([
      { entity_id: "light.cucina", domain: "light", service: "turn_on", service_data: { brightness_pct: 100 } },
    ]);
    expect(dialog()).toBeNull();
  });
});
