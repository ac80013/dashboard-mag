/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextCardWidget } from "./text-card-widget";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.useRealTimers());

describe("card Saluto", () => {
  it("a mezzanotte passa da sola a «Buon anno»", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 58, 30));
    const box = document.createElement("div");
    const root = createRoot(box);
    act(() => root.render(createElement(TextCardWidget, { text: "Antony", type: "greeting", width: 520 })));
    expect(box.querySelector("[data-greeting]")?.textContent).toBe("Buon San Silvestro, Antony");
    act(() => void vi.advanceTimersByTime(3 * 60_000));
    expect(box.querySelector("[data-greeting]")?.textContent).toBe("Buon anno, Antony");
    act(() => root.unmount());
  });

  it("la card di testo normale resta com'era", () => {
    const box = document.createElement("div");
    const root = createRoot(box);
    act(() => root.render(createElement(TextCardWidget, { text: "Salotto", type: "title" })));
    expect(box.querySelector("[data-greeting]")).toBeNull();
    expect(box.querySelector("h2")?.textContent).toBe("Salotto");
    act(() => root.unmount());
  });
});
