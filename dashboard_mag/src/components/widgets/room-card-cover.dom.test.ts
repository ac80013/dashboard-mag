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

  function coverButton(): HTMLButtonElement | null {
    return host!.querySelector<HTMLButtonElement>("button[aria-label$='la tapparella']");
  }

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

  it("con la tapparella scelta mostra il pulsante, con l'etichetta giusta per lo stato", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100 })]);
    render();
    expect(coverButton()?.getAttribute("aria-label")).toBe("Chiudi la tapparella");

    act(() => useEntityStateStore.getState().setStates([cover("closed", { current_position: 0 })]));
    expect(coverButton()?.getAttribute("aria-label")).toBe("Apri la tapparella");

    act(() => useEntityStateStore.getState().setStates([cover("closing", { current_position: 40 })]));
    expect(coverButton()?.getAttribute("aria-label")).toBe("Ferma la tapparella");
  });

  it("il tocco chiude una tapparella aperta", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    expect(serviceBodies()).toEqual([{ entity_id: COVER, domain: "cover", service: "close_cover" }]);
  });

  it("il tocco apre una tapparella chiusa", async () => {
    useEntityStateStore.getState().setStates([cover("closed", { current_position: 0 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    expect(serviceBodies()).toEqual([{ entity_id: COVER, domain: "cover", service: "open_cover" }]);
  });

  it("il tocco ferma una tapparella in movimento", async () => {
    useEntityStateStore.getState().setStates([cover("opening", { current_position: 20 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    expect(serviceBodies()).toEqual([{ entity_id: COVER, domain: "cover", service: "stop_cover" }]);
  });

  it("il tocco sul pulsante non apre la pagina della stanza", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100 })]);
    const onCardClick = vi.fn();
    render({ onCardClick });
    await act(async () => {
      coverButton()!.click();
    });
    expect(onCardClick).not.toHaveBeenCalled();
    expect(serviceBodies()).toHaveLength(1);
  });

  it("due tocchi ravvicinati mandano un solo comando", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100 })]);
    let release: (value: { ok: boolean; status: number; json: () => Promise<unknown> }) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((resolve) => {
            release = resolve as typeof release;
          })
      )
    );
    render();
    await act(async () => {
      coverButton()!.click();
      coverButton()!.click();
    });
    expect(serviceBodies()).toHaveLength(1);
    await act(async () => {
      release({ ok: true, status: 200, json: async () => [] });
    });
  });

  it("tapparella non raggiungibile: pulsante disattivato e nessun comando", async () => {
    useEntityStateStore.getState().setStates([cover("unavailable")]);
    render();
    const button = coverButton();
    expect(button?.disabled).toBe(true);
    await act(async () => {
      button!.click();
    });
    expect(serviceBodies()).toHaveLength(0);
  });

  it("dopo il comando rilegge lo stato da Home Assistant", async () => {
    vi.useFakeTimers();
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100 })]);
    render();
    await act(async () => {
      coverButton()!.click();
    });
    const urlsBefore = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(urlsBefore).toEqual(["/api/ha/call-service"]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    const urlsAfter = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(urlsAfter).toEqual(["/api/ha/call-service", "/api/ha/state"]);
  });
});
