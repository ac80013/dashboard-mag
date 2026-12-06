/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FloatingButtonCard } from "@/components/widgets/floating-button-card";
import { FloatingPersonCard } from "@/components/widgets/floating-person-card";
import { useEntityStateStore, type EntityState } from "@/stores/entity-state-store";
import { useLanguageStore } from "@/stores/language-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Il suono del tocco usa Web Audio: qui non serve.
vi.mock("@/lib/ui-click", () => ({ playUiClick: vi.fn() }));

function entity(id: string, state: string, attributes: Record<string, unknown> = {}): EntityState {
  return { entity_id: id, state, attributes };
}

describe("Card Pulsante e Persona flottanti", () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;
  let fetchMock: ReturnType<typeof vi.fn>;

  const states = () => [
    entity("switch.portone", "off", { friendly_name: "Portone" }),
    entity("person.vincenzo", "not_home", { friendly_name: "Vincenzo" }),
  ];

  beforeEach(() => {
    localStorage.clear();
    useLanguageStore.setState({ language: "it", ready: true });
    useEntityStateStore.setState({ states: {}, updatedAt: null, error: null, optimisticLockUntil: {} });
    useEntityStateStore.getState().setStates(states());
    fetchMock = vi.fn(async (url: unknown) => ({
      ok: true,
      status: 200,
      json: async () => (String(url).includes("/api/ha/state") ? states() : {}),
    }));
    vi.stubGlobal("fetch", fetchMock);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    host = null;
    root = null;
    vi.unstubAllGlobals();
  });

  function renderButton(width: number, layout: "horizontal" | "square" = "horizontal") {
    act(() => {
      root!.render(
        createElement(FloatingButtonCard, {
          widget: {
            id: "b1",
            title: "Portone",
            entity_id: "switch.portone",
            icon: "KeyRound",
            card_layout: layout,
            width,
            height: layout === "square" ? 160 : 72,
          },
          storageScope: "test",
        })
      );
    });
    return host!.querySelector<HTMLElement>("[data-card-type='button_card'] > div")!;
  }

  function renderPerson(width: number, layout: "horizontal" | "square" = "horizontal") {
    act(() => {
      root!.render(
        createElement(FloatingPersonCard, {
          widget: {
            id: "p1",
            title: "Vincenzo",
            entity_id: "person.vincenzo",
            card_layout: layout,
            show_status: true,
            width,
            height: layout === "square" ? 160 : 72,
          },
          storageScope: "test",
        })
      );
    });
    return host!.querySelector<HTMLElement>("[data-card-type='person_card'] > div")!;
  }

  it("il pulsante portone (interruttore) accende lo switch al tocco", async () => {
    renderButton(154);
    const run = host!.querySelector<HTMLButtonElement>("button[aria-label='Esegui']")!;
    await act(async () => {
      run.click();
    });
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/ha/call-service"));
    expect(call).toBeTruthy();
    expect(JSON.parse((call![1] as { body: string }).body)).toEqual({
      entity_id: "switch.portone",
      domain: "switch",
      service: "turn_on",
    });
  });

  it("il pulsante stretto usa i margini stretti, quello largo no", () => {
    const narrow = renderButton(154);
    expect(narrow.classList.contains("px-3")).toBe(true);
    expect(narrow.classList.contains("px-3.5")).toBe(false);
    const wide = renderButton(236);
    expect(wide.classList.contains("px-3.5")).toBe(true);
  });

  it("la persona stretta usa i margini stretti, quella larga no", () => {
    const narrow = renderPerson(154);
    expect(narrow.classList.contains("px-3")).toBe(true);
    expect(narrow.classList.contains("px-3.5")).toBe(false);
    const wide = renderPerson(236);
    expect(wide.classList.contains("px-3.5")).toBe(true);
  });

  it("le card quadrate non cambiano", () => {
    const square = renderButton(144, "square");
    expect(square.className).toContain("min-h-[10rem]");
    const personSquare = renderPerson(144, "square");
    expect(personSquare.className).toContain("min-h-[10rem]");
  });

  it("il nome lungo entra nel pulsante stretto (nessun taglio per i margini)", () => {
    const card = renderButton(154);
    // Con margini stretti il blocco del nome è largo almeno quanto "Buongiorno" (70 px circa).
    expect(card.className).toContain("gap-3");
    expect(card.className).not.toContain("gap-3.5");
  });
});
