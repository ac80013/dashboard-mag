import { describe, expect, it } from "vitest";
import { easterSunday, greetingFontSize, greetingText, holidayGreeting, timeGreeting } from "./greeting";

const at = (y: number, m: number, d: number, h = 10, min = 0) => new Date(y, m - 1, d, h, min);

describe("saluto della Home", () => {
  it("cambia con l'ora", () => {
    const hello = (h: number, min = 0) => timeGreeting(at(2026, 11, 10, h, min));
    expect([hello(4, 59), hello(5), hello(12, 59), hello(13), hello(17, 59), hello(18), hello(0)]).toEqual([
      "Buonasera", "Buongiorno", "Buongiorno", "Buon pomeriggio", "Buon pomeriggio", "Buonasera", "Buonasera",
    ]);
  });

  it("nei giorni di festa saluta la festa, tutto il giorno", () => {
    expect(greetingText(at(2026, 12, 25, 8), "Antony")).toBe("Buon Natale, Antony");
    expect(greetingText(at(2026, 12, 31, 23, 59), "Antony")).toBe("Buon San Silvestro, Antony");
    expect(greetingText(at(2027, 1, 1, 0), "Antony")).toBe("Buon anno, Antony");
    expect(greetingText(at(2027, 1, 2, 9), "Antony")).toBe("Buongiorno, Antony");
    expect(holidayGreeting(at(2026, 12, 30))).toBeNull();
  });

  it("trova Pasqua e Pasquetta", () => {
    expect(easterSunday(2024)).toEqual({ month: 3, day: 31 });
    expect(easterSunday(2026)).toEqual({ month: 4, day: 5 });
    expect(easterSunday(2027)).toEqual({ month: 3, day: 28 });
    expect(holidayGreeting(at(2024, 4, 1))).toBe("Buona Pasquetta");
    expect(holidayGreeting(at(2027, 3, 28))).toBe("Buona Pasqua");
  });

  it("senza nome resta solo il saluto, e il testo si adatta alla larghezza", () => {
    expect(greetingText(at(2026, 11, 10, 9), "  ")).toBe("Buongiorno");
    expect(greetingFontSize("Buongiorno", 1100)).toBe(64);
    expect(greetingFontSize("Buon pomeriggio, Antony e Giulia", 300)).toBeLessThan(20);
  });
});
