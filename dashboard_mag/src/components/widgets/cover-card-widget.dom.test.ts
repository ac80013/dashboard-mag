/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CoverCardWidget } from "@/components/widgets/cover-card-widget";
import { useEntityStateStore, type EntityState } from "@/stores/entity-state-store";
import { useLanguageStore } from "@/stores/language-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Il suono del tocco usa Web Audio: qui non serve.
vi.mock("@/lib/ui-click", () => ({ playUiClick: vi.fn() }));

const COVER = "cover.porta_cucina";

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

describe("CoverCardWidget (dopo lo spostamento del popup)", () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;

  function render(props: Record<string, unknown> = {}) {
    act(() => {
      root!.render(
        createElement(CoverCardWidget, {
          id: "cover-1",
          type: "cover_card",
          title: "Porta Cucina",
          entity_id: COVER,
          ...props,
        } as never)
      );
    });
  }

  const buttons = (label: string) => [...host!.querySelectorAll<HTMLButtonElement>(`button[aria-label='${label}']`)];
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

  it("di default il tocco apre o chiude, e non c'è nessun popup", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render();
    await act(async () => {
      buttons("Giù")[0].click();
    });
    expect(serviceBodies()).toEqual([{ entity_id: COVER, domain: "cover", service: "close_cover" }]);
    expect(dialog()).toBeNull();
  });

  it("chiusa: il tocco la apre; in movimento: la ferma", async () => {
    useEntityStateStore.getState().setStates([cover("closed", { current_position: 0, supported_features: 15 })]);
    render();
    await act(async () => {
      buttons("Su")[0].click();
    });
    expect(serviceBodies().at(-1)).toEqual({ entity_id: COVER, domain: "cover", service: "open_cover" });

    act(() => useEntityStateStore.getState().setStates([cover("opening", { current_position: 30, supported_features: 15 })]));
    await act(async () => {
      buttons("Stop")[0].click();
    });
    expect(serviceBodies().at(-1)).toEqual({ entity_id: COVER, domain: "cover", service: "stop_cover" });
  });

  it("con «more_info» il nome apre il popup e l'icona alterna ancora", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 60, supported_features: 15 })]);
    render({ tap_action: "more_info" });
    expect(dialog()).toBeNull();

    await act(async () => {
      buttons("Controlla tapparella")[0].click();
    });
    expect(dialog()?.querySelector("h3")?.textContent).toBe("Porta Cucina");
    expect(dialog()?.textContent).toContain("60% · Aperta al 60%");
    expect(serviceBodies()).toHaveLength(0);

    await act(async () => {
      popupButton("Giù")!.click();
    });
    expect(serviceBodies()).toEqual([{ entity_id: COVER, domain: "cover", service: "close_cover" }]);

    act(() => document.body.querySelector<HTMLButtonElement>("button[aria-label='Chiudi finestra']")!.click());
    expect(dialog()).toBeNull();

    await act(async () => {
      buttons("Giù")[0].click();
    });
    expect(serviceBodies().at(-1)).toEqual({ entity_id: COVER, domain: "cover", service: "close_cover" });
  });

  it("mostra lo stato sotto il nome quando richiesto", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render({ show_status: true });
    expect(host!.textContent).toContain("Aperta");
  });

  it("nella forma con i tasti, Su / Stop / Giù comandano la tapparella", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render({ card_layout: "controls" });
    await act(async () => {
      buttons("Su").at(-1)!.click();
    });
    await act(async () => {
      buttons("Stop").at(-1)!.click();
    });
    await act(async () => {
      buttons("Giù").at(-1)!.click();
    });
    expect(serviceBodies()).toEqual([
      { entity_id: COVER, domain: "cover", service: "open_cover" },
      { entity_id: COVER, domain: "cover", service: "stop_cover" },
      { entity_id: COVER, domain: "cover", service: "close_cover" },
    ]);
  });
});
