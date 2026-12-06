/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetConfig } from "@/stores/onboarding-store";

// Le card annidate e le schede vere hanno i loro test: qui conta solo il gesto.
vi.mock("./smart-stack-child", () => ({
  SmartStackChild: ({ child }: { child: WidgetConfig }) =>
    createElement(
      "div",
      { "data-slide": child.type },
      createElement("button", { type: "button", "data-slide-button": child.type }, "bottone"),
      createElement("a", { href: "#x", "data-slide-link": child.type }, "link"),
      createElement("span", { "data-slide-body": child.type }, child.type)
    ),
}));
vi.mock("@/components/weather/weather-bottom-sheet", () => ({
  WeatherBottomSheet: ({ entityId, onClose }: { entityId: string; onClose: () => void }) =>
    createPortal(
      createElement(
        "div",
        { "data-sheet": "weather", "data-entity": entityId },
        createElement("button", { type: "button", "data-sheet-close": "", onClick: onClose }, "x"),
        createElement("p", { "data-sheet-body": "" }, "dettagli")
      ),
      document.body
    ),
}));
vi.mock("./calendar-month-sheet", () => ({
  CalendarMonthSheet: ({ onClose }: { onClose: () => void }) =>
    createPortal(
      createElement("div", { "data-sheet": "calendar" }, createElement("button", { type: "button", "data-sheet-close": "", onClick: onClose }, "x")),
      document.body
    ),
}));
vi.mock("./trash-schedule-sheet", () => ({
  TrashScheduleSheet: ({ child, onClose }: { child: WidgetConfig; onClose: () => void }) =>
    createPortal(
      createElement("div", { "data-sheet": "trash", "data-entity": child.entity_id ?? "" }, createElement("button", { type: "button", "data-sheet-close": "", onClick: onClose }, "x")),
      document.body
    ),
}));

import { FloatingSmartStack } from "./floating-smart-stack";
import { SmartStackWidget } from "./smart-stack-widget";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WEATHER: WidgetConfig = { id: "w", type: "weather_card", title: "Meteo", entity_id: "weather.casa" } as WidgetConfig;
const CALENDAR: WidgetConfig = { id: "c", type: "calendar_card", title: "Calendario", entity_id: "", calendar_view: "date" } as WidgetConfig;
const TRASH: WidgetConfig = { id: "t", type: "trash_card", title: "Rifiuti", entity_id: "sensor.raccolta_rifiuti" } as WidgetConfig;
const MEDIA: WidgetConfig = { id: "m", type: "media_card", title: "Musica", entity_id: "media_player.x" } as WidgetConfig;

let host: HTMLDivElement;
let root: Root;

function mount(node: Parameters<Root["render"]>[0]) {
  act(() => {
    root.render(node);
  });
}

function fire(target: Element, type: string, x = 100, y = 100) {
  const Ctor = (globalThis as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent;
  act(() => {
    target.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  });
}

/** Tocco: giù, su, click (come fa il browser). */
function tap(target: Element, opts?: { x?: number; y?: number; dx?: number; holdMs?: number }) {
  const x = opts?.x ?? 100;
  const y = opts?.y ?? 100;
  fire(target, "pointerdown", x, y);
  if (opts?.holdMs) act(() => void vi.advanceTimersByTime(opts.holdMs!));
  fire(target, "pointerup", x + (opts?.dx ?? 0), y);
  fire(target, "click", x + (opts?.dx ?? 0), y);
}

const sheet = (kind?: string) => document.body.querySelector(kind ? `[data-sheet="${kind}"]` : "[data-sheet]");
const shownSlide = () => host.querySelector("[data-slide]")?.getAttribute("data-slide");
const body = () => host.querySelector("[data-slide-body]") as Element;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 4, 18, 34));
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("smart stack: il tocco apre i dettagli", () => {
  it("meteo → scheda del meteo con la sua entità", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER, CALENDAR, TRASH], autoplay: false }));
    expect(shownSlide()).toBe("weather_card");
    tap(body());
    expect(sheet("weather")?.getAttribute("data-entity")).toBe("weather.casa");
  });

  it("calendario → scheda del calendario; rifiuti → scheda dei rifiuti", () => {
    mount(createElement(SmartStackWidget, { slides: [CALENDAR], autoplay: false }));
    tap(body());
    expect(sheet("calendar")).not.toBeNull();

    mount(createElement(SmartStackWidget, { slides: [TRASH], autoplay: false }));
    act(() => (sheet("calendar")?.querySelector("[data-sheet-close]") as HTMLElement).click());
    expect(sheet()).toBeNull();
    tap(body());
    expect(sheet("trash")?.getAttribute("data-entity")).toBe("sensor.raccolta_rifiuti");
  });

  it("si chiude dal pulsante della scheda e la stack resta com'era", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER, CALENDAR], autoplay: false }));
    tap(body());
    expect(sheet("weather")).not.toBeNull();
    act(() => (sheet("weather")?.querySelector("[data-sheet-close]") as HTMLElement).click());
    expect(sheet()).toBeNull();
    expect(shownSlide()).toBe("weather_card");
  });

  it("uno swipe cambia card e non apre nulla", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER, CALENDAR, TRASH], autoplay: false }));
    tap(body(), { dx: -90 });
    expect(sheet()).toBeNull();
    expect(shownSlide()).toBe("calendar_card");
    tap(body(), { dx: 90 });
    expect(sheet()).toBeNull();
    expect(shownSlide()).toBe("weather_card");
  });

  it("un movimento piccolo è ancora un tocco, uno medio non è né tocco né swipe", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER, CALENDAR], autoplay: false }));
    tap(body(), { dx: 25 });
    expect(sheet()).toBeNull();
    expect(shownSlide()).toBe("weather_card");
    tap(body(), { dx: 8 });
    expect(sheet("weather")).not.toBeNull();
  });

  it("pressione lunga (entra in modifica) non apre i dettagli", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER], autoplay: false }));
    tap(body(), { holdMs: 650 });
    expect(sheet()).toBeNull();
  });

  it("in modifica (paused) il tocco non apre nulla", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER], autoplay: false, paused: true }));
    tap(body());
    expect(sheet()).toBeNull();
  });

  it("i pulsanti e i link dentro la card tengono il loro comportamento", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER], autoplay: false }));
    tap(host.querySelector("[data-slide-button]") as Element);
    expect(sheet()).toBeNull();
    tap(host.querySelector("[data-slide-link]") as Element);
    expect(sheet()).toBeNull();
  });

  it("le altre card (musica) non aprono schede", () => {
    mount(createElement(SmartStackWidget, { slides: [MEDIA], autoplay: false }));
    tap(body());
    expect(sheet()).toBeNull();
  });

  it("un click senza tocco prima (altro gesto) non apre nulla", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER], autoplay: false }));
    fire(body(), "click");
    expect(sheet()).toBeNull();
  });

  it("con la scheda aperta la rotazione automatica si ferma", () => {
    mount(createElement(SmartStackWidget, { slides: [WEATHER, CALENDAR], autoplay: true, interval_seconds: 3 }));
    tap(body());
    expect(sheet("weather")).not.toBeNull();
    act(() => void vi.advanceTimersByTime(30_000));
    expect(shownSlide()).toBe("weather_card");
    act(() => (sheet("weather")?.querySelector("[data-sheet-close]") as HTMLElement).click());
    act(() => void vi.advanceTimersByTime(20_000));
    expect(shownSlide()).toBe("calendar_card");
  });
});

describe("smart stack sul tabellone: la scheda aperta non fa partire la modifica", () => {
  const widget = { id: "s1", type: "smart_stack", title: "Stack", children: [WEATHER], autoplay: false, width: 300, height: 300 } as WidgetConfig & {
    children: WidgetConfig[];
  };

  it("toccare e restare sulla scheda per più di mezzo secondo non entra in modifica", () => {
    const onEnterEditMode = vi.fn();
    mount(createElement(FloatingSmartStack, { widget, onEnterEditMode }));
    tap(body());
    expect(sheet("weather")).not.toBeNull();
    fire(sheet("weather")!.querySelector("[data-sheet-body]")!, "pointerdown");
    act(() => void vi.advanceTimersByTime(800));
    expect(onEnterEditMode).not.toHaveBeenCalled();
  });

  it("la pressione lunga sulla card continua a entrare in modifica", () => {
    const onEnterEditMode = vi.fn();
    mount(createElement(FloatingSmartStack, { widget, onEnterEditMode }));
    fire(body(), "pointerdown");
    act(() => void vi.advanceTimersByTime(600));
    expect(onEnterEditMode).toHaveBeenCalledTimes(1);
  });
});
