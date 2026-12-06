/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CoverControlModal } from "@/components/widgets/cover-control-modal";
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

function fetchedUrls(): string[] {
  return (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map((call) => String(call[0]));
}

describe("CoverControlModal", () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;
  let onClose: ReturnType<typeof vi.fn>;

  function render(props: Record<string, unknown> = {}) {
    act(() => {
      root!.render(createElement(CoverControlModal, { entity_id: COVER, title: "Finestra Cucina", onClose, ...props }));
    });
  }

  const dialog = () => document.body.querySelector<HTMLElement>("[role='dialog']");
  const button = (label: string) =>
    [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === label) ?? null;

  beforeEach(() => {
    onClose = vi.fn();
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

  it("mostra nome, posizione e stato", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 75, supported_features: 15 })]);
    render();
    expect(dialog()?.textContent).toContain("Finestra Cucina");
    expect(dialog()?.textContent).toContain("75% · Aperta al 75%");
  });

  it("senza nome usa «Tapparella»", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render({ title: undefined });
    expect(dialog()?.querySelector("h3")?.textContent).toBe("Tapparella");
  });

  it("con la posizione mostra lo slider, senza no", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 60, supported_features: 15 })]);
    render();
    expect(document.body.querySelector("input[type='range']")).not.toBeNull();

    act(() => useEntityStateStore.getState().setStates([cover("open", { supported_features: 11 })]));
    expect(document.body.querySelector("input[type='range']")).toBeNull();
    expect(dialog()?.textContent).not.toContain("%");
  });

  it("Su, Stop e Giù mandano il comando giusto", async () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render();
    await act(async () => button("Su")!.click());
    await act(async () => button("Stop")!.click());
    await act(async () => button("Giù")!.click());
    expect(serviceBodies()).toEqual([
      { entity_id: COVER, domain: "cover", service: "open_cover" },
      { entity_id: COVER, domain: "cover", service: "stop_cover" },
      { entity_id: COVER, domain: "cover", service: "close_cover" },
    ]);
  });

  it("mostra solo i tasti che la tapparella sa fare", () => {
    useEntityStateStore.getState().setStates([cover("open", { supported_features: 3 })]);
    render();
    expect(button("Su")).not.toBeNull();
    expect(button("Giù")).not.toBeNull();
    expect(button("Stop")).toBeNull();
  });

  it("non raggiungibile: tasti disattivati e nessun comando", async () => {
    useEntityStateStore.getState().setStates([cover("unavailable", { supported_features: 15 })]);
    render();
    expect(dialog()?.textContent).toContain("Non disponibile");
    for (const label of ["Su", "Stop", "Giù"]) expect(button(label)?.disabled).toBe(true);
    await act(async () => button("Giù")!.click());
    expect(serviceBodies()).toHaveLength(0);
  });

  it("si chiude con lo sfondo e con Esc, non con un tocco dentro", () => {
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render();
    act(() => dialog()!.click());
    expect(onClose).not.toHaveBeenCalled();

    act(() => document.body.querySelector<HTMLButtonElement>("button[aria-label='Chiudi finestra']")!.click());
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("lo slider manda la posizione dopo una breve pausa", async () => {
    vi.useFakeTimers();
    useEntityStateStore.getState().setStates([cover("open", { current_position: 100, supported_features: 15 })]);
    render();
    const slider = document.body.querySelector<HTMLInputElement>("input[type='range']")!;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setValue.call(slider, "40");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(serviceBodies()).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(serviceBodies()).toEqual([
      { entity_id: COVER, domain: "cover", service: "set_cover_position", service_data: { position: 40 } },
    ]);
  });

  it("dopo un comando rilegge lo stato; mentre si muove lo rilegge ogni 1,5 secondi", async () => {
    vi.useFakeTimers();
    const moving = cover("opening", { current_position: 20, supported_features: 15 });
    // Come in Home Assistant: la lettura dello stato restituisce l'elenco di tutte le entità.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => (url === "/api/ha/state" ? [moving] : {}),
      }))
    );
    useEntityStateStore.getState().setStates([moving]);
    render();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(fetchedUrls()).toEqual(["/api/ha/state"]);

    await act(async () => button("Stop")!.click());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(fetchedUrls()).toContain("/api/ha/call-service");
    expect(fetchedUrls().filter((u) => u === "/api/ha/state").length).toBeGreaterThanOrEqual(2);
  });
});
