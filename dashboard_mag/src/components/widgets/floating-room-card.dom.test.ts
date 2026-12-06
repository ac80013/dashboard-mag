/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FloatingRoomCard } from "@/components/widgets/floating-room-card";
import { useEntityStateStore, type EntityState } from "@/stores/entity-state-store";
import { useLanguageStore } from "@/stores/language-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Il suono del tocco usa Web Audio: qui non serve.
vi.mock("@/lib/ui-click", () => ({ playUiClick: vi.fn() }));

const COVER = "cover.finestra_cucina";
const LIGHT = "light.cucina";

function entity(id: string, state: string, attributes: Record<string, unknown> = {}): EntityState {
  return { entity_id: id, state, attributes };
}

function pointer(el: Element, type: "pointerdown" | "pointerup" | "pointerleave") {
  el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
}

describe("FloatingRoomCard: tocco e pressione lunga", () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;
  let capture: ReturnType<typeof vi.fn>;
  let onEnterEditMode: ReturnType<typeof vi.fn>;
  let onCardClick: ReturnType<typeof vi.fn>;

  function render() {
    act(() => {
      root!.render(
        createElement(FloatingRoomCard, {
          widget: {
            id: "room-cucina",
            title: "Cucina",
            entity_id: "",
            light_entity_id: LIGHT,
            cover_entity_id: COVER,
          },
          storageScope: "test",
          onEnterEditMode,
          onCardClick,
        })
      );
    });
  }

  const wrapper = () => host!.querySelector<HTMLElement>("[data-card-type='room_card']")!;
  const title = () => [...host!.querySelectorAll("p")].find((p) => p.textContent === "Cucina")!;
  const coverButton = () => host!.querySelector<HTMLButtonElement>("button[aria-label='Controlla tapparella']")!;
  const dialog = () => document.body.querySelector<HTMLElement>("[role='dialog']");

  beforeEach(() => {
    localStorage.clear();
    useLanguageStore.setState({ language: "it", ready: true });
    useEntityStateStore.setState({ states: {}, updatedAt: null, error: null, optimisticLockUntil: {} });
    useEntityStateStore
      .getState()
      .setStates([
        entity(LIGHT, "off"),
        entity(COVER, "open", { current_position: 100, supported_features: 15, friendly_name: "Finestra Cucina" }),
      ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => [] }))
    );
    capture = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "setPointerCapture", { configurable: true, value: capture });
    onEnterEditMode = vi.fn();
    onCardClick = vi.fn();
    vi.useFakeTimers();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    delete (HTMLElement.prototype as { setPointerCapture?: unknown }).setPointerCapture;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("toccando la tessera non cattura il puntatore (in Chrome toglierebbe il click ai pulsanti)", () => {
    render();
    act(() => pointer(wrapper(), "pointerdown"));
    act(() => pointer(coverButton(), "pointerdown"));
    act(() => pointer(title(), "pointerdown"));
    expect(capture).not.toHaveBeenCalled();
  });

  it("il pulsante tapparella apre il popup anche dopo pointerdown e pointerup", async () => {
    render();
    const button = coverButton();
    await act(async () => {
      pointer(button, "pointerdown");
      pointer(button, "pointerup");
      button.click();
    });
    expect(dialog()?.textContent).toContain("Finestra Cucina");
    expect(onCardClick).not.toHaveBeenCalled();
    expect(onEnterEditMode).not.toHaveBeenCalled();
  });

  it("il tocco sul corpo della tessera la apre", async () => {
    render();
    await act(async () => {
      pointer(title(), "pointerdown");
      pointer(title(), "pointerup");
      title().click();
    });
    expect(onCardClick).toHaveBeenCalledTimes(1);
    expect(onEnterEditMode).not.toHaveBeenCalled();
  });

  it("la pressione lunga sul corpo entra in modifica", async () => {
    render();
    act(() => pointer(title(), "pointerdown"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(onEnterEditMode).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(onEnterEditMode).toHaveBeenCalledTimes(1);
  });

  it("rilasciando prima la pressione lunga non parte", async () => {
    render();
    act(() => pointer(title(), "pointerdown"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    act(() => pointer(wrapper(), "pointerup"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(onEnterEditMode).not.toHaveBeenCalled();
  });

  it("tenendo premuto un pulsante non si entra in modifica", async () => {
    render();
    act(() => pointer(coverButton(), "pointerdown"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(onEnterEditMode).not.toHaveBeenCalled();
  });
});
