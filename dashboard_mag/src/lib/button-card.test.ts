import { describe, expect, it } from "vitest";
import { buttonCardDomain, buttonCardService, isButtonCardEntityId } from "@/lib/button-card";

describe("Card Pulsante: entità ammesse", () => {
  it("accetta script, pulsanti, scene e interruttori", () => {
    for (const id of ["script.buonanotte", "button.suoneria", "input_button.test", "scene.relax", "switch.portone"]) {
      expect(isButtonCardEntityId(id)).toBe(true);
    }
  });

  it("non accetta le altre entità", () => {
    for (const id of ["light.cucina", "cover.porta_studio", "lock.portone", "sensor.temperatura", "portone"]) {
      expect(isButtonCardEntityId(id)).toBe(false);
      expect(buttonCardService(id)).toBeNull();
    }
    expect(buttonCardDomain("lock.portone")).toBeNull();
  });
});

describe("Card Pulsante: servizio chiamato al tocco", () => {
  it("script e scene vengono accesi", () => {
    expect(buttonCardService("script.buongiorno")).toEqual({ domain: "script", service: "turn_on" });
    expect(buttonCardService("scene.relax")).toEqual({ domain: "scene", service: "turn_on" });
  });

  it("i pulsanti vengono premuti", () => {
    expect(buttonCardService("button.suoneria")).toEqual({ domain: "button", service: "press" });
    expect(buttonCardService("input_button.test")).toEqual({ domain: "input_button", service: "press" });
  });

  it("un interruttore (apri portone) viene acceso", () => {
    expect(buttonCardService("switch.portone")).toEqual({ domain: "switch", service: "turn_on" });
  });
});
