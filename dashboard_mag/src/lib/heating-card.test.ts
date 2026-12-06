import { describe, expect, it } from "vitest";
import {
  clampHeatingCardHeight,
  clampHeatingCardWidth,
  guessHeatingKind,
  looksLikeSplit,
  heatingStatus,
  heatingSummary,
  isHeatingActive,
  isHeatingEntityId,
  normalizeHeatingKind,
} from "./heating-card";

const climate = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: "climate.salotto",
  state,
  attributes,
});

describe("heatingStatus", () => {
  it("climate: usa hvac_action quando c'è", () => {
    expect(heatingStatus(climate("heat", { hvac_action: "heating" }))).toBe("heating");
    expect(heatingStatus(climate("cool", { hvac_action: "cooling" }))).toBe("cooling");
    expect(heatingStatus(climate("heat", { hvac_action: "idle" }))).toBe("idle");
    expect(heatingStatus(climate("heat", { hvac_action: "off" }))).toBe("off");
    expect(heatingStatus(climate("fan_only", { hvac_action: "fan" }))).toBe("running");
  });

  it("climate spento è spento anche se l'azione è rimasta vecchia", () => {
    expect(heatingStatus(climate("off", { hvac_action: "heating" }))).toBe("off");
  });

  it("climate senza hvac_action: deduce dalle temperature", () => {
    expect(heatingStatus(climate("heat", { current_temperature: 19, temperature: 21 }))).toBe("heating");
    expect(heatingStatus(climate("heat", { current_temperature: 22, temperature: 21 }))).toBe("idle");
    expect(heatingStatus(climate("cool", { current_temperature: 27, temperature: 24 }))).toBe("cooling");
    expect(heatingStatus(climate("cool", { current_temperature: 23, temperature: 24 }))).toBe("idle");
    expect(heatingStatus(climate("heat"))).toBe("heating");
  });

  it("climate auto/heat_cool: guarda le soglie", () => {
    const attrs = { current_temperature: 17, target_temp_low: 20, target_temp_high: 25 };
    expect(heatingStatus(climate("heat_cool", attrs))).toBe("heating");
    expect(heatingStatus(climate("heat_cool", { ...attrs, current_temperature: 27 }))).toBe("cooling");
    expect(heatingStatus(climate("heat_cool", { ...attrs, current_temperature: 22 }))).toBe("idle");
    expect(heatingStatus(climate("auto"))).toBe("running");
  });

  it("interruttori, valvole e sensori: acceso = scalda", () => {
    expect(heatingStatus({ entity_id: "switch.pavimento_bagno", state: "on" })).toBe("heating");
    expect(heatingStatus({ entity_id: "valve.zona_notte", state: "open" })).toBe("heating");
    expect(heatingStatus({ entity_id: "binary_sensor.caldaia", state: "on" })).toBe("heating");
    expect(heatingStatus({ entity_id: "switch.pavimento_bagno", state: "off" })).toBe("off");
    expect(heatingStatus({ entity_id: "valve.zona_notte", state: "closed" })).toBe("off");
  });

  it("non disponibile o mancante", () => {
    expect(heatingStatus(undefined)).toBe("unavailable");
    expect(heatingStatus(climate("unavailable"))).toBe("unavailable");
    expect(heatingStatus({ entity_id: "switch.x", state: "unknown" })).toBe("unavailable");
  });
});

describe("riepilogo", () => {
  it("conta gli attivi", () => {
    const statuses = ["heating", "idle", "cooling", "off", "running", "unavailable"] as const;
    expect(statuses.filter(isHeatingActive)).toEqual(["heating", "cooling", "running"]);
    expect(heatingSummary(statuses)).toEqual({ active: 3, total: 6 });
  });
});

describe("guessHeatingKind", () => {
  it("riconosce dal nome", () => {
    expect(guessHeatingKind("switch.bagno_pavimento")).toBe("floor");
    expect(guessHeatingKind("climate.x", "Riscaldamento a pavimento")).toBe("floor");
    expect(guessHeatingKind("climate.studio", "Termosifone studio")).toBe("radiator");
    expect(guessHeatingKind("valve.cucina")).toBe("radiator");
    expect(guessHeatingKind("climate.altro")).toBe("radiator");
  });
});

describe("looksLikeSplit", () => {
  it("riconosce split e condizionatori", () => {
    expect(looksLikeSplit("climate.camera", "Split camera")).toBe(true);
    expect(looksLikeSplit("climate.salotto", "Condizionatore salotto")).toBe(true);
    expect(looksLikeSplit("climate.bagno", "Pavimento bagno")).toBe(false);
  });
});

describe("altro", () => {
  it("normalizza il tipo", () => {
    expect(normalizeHeatingKind("floor")).toBe("floor");
    expect(normalizeHeatingKind("pippo")).toBeNull();
  });
  it("limita le dimensioni", () => {
    expect(clampHeatingCardWidth(10)).toBe(260);
    expect(clampHeatingCardHeight(5000)).toBe(720);
    expect(clampHeatingCardWidth(Number.NaN)).toBe(380);
  });
  it("accetta solo i domini previsti", () => {
    expect(isHeatingEntityId("climate.x")).toBe(true);
    expect(isHeatingEntityId("sensor.x")).toBe(false);
  });
});
