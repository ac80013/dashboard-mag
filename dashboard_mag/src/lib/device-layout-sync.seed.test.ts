// @vitest-environment node
import { describe, expect, it } from "vitest";

describe("cosa fare dopo aver letto il server", () => {
  const layout = (updatedAt: string, entries: Record<string, string>) => ({
    updatedAt,
    stage: { w: 1280, h: 800 },
    entries,
  });

  it("server non raggiungibile: non si tocca niente", async () => {
    const { planSync } = await import("./device-layout-sync");
    expect(planSync({ remote: { kind: "error" }, local: { a: "1" }, appliedRevision: null, landscape: true })).toEqual({
      kind: "wait",
    });
  });

  it("niente sul server: la prima disposizione la dà il primo schermo orizzontale che ha delle card", async () => {
    const { planSync } = await import("./device-layout-sync");
    expect(planSync({ remote: { kind: "none" }, local: { a: "1" }, appliedRevision: null, landscape: true })).toEqual({
      kind: "seed",
    });
    // Il telefono in verticale non pubblica: le sue posizioni sono quelle verticali.
    expect(planSync({ remote: { kind: "none" }, local: { a: "1" }, appliedRevision: null, landscape: false })).toEqual({
      kind: "wait",
    });
    // Senza card posizionate non c'è niente da pubblicare.
    expect(planSync({ remote: { kind: "none" }, local: {}, appliedRevision: null, landscape: true })).toEqual({
      kind: "wait",
    });
  });

  it("disposizione nuova sul server: si adotta", async () => {
    const { planSync } = await import("./device-layout-sync");
    const remote = { kind: "found" as const, layout: layout("2026-12-03T10:00:00Z", { a: "2" }) };
    expect(planSync({ remote, local: { a: "1" }, appliedRevision: "2026-12-02T10:00:00Z", landscape: true })).toEqual({
      kind: "apply",
      layout: remote.layout,
    });
    // Anche in verticale (il telefono ricalcola la sua).
    expect(planSync({ remote, local: { a: "1" }, appliedRevision: null, landscape: false }).kind).toBe("apply");
  });

  it("già adottata: non si ricarica a ogni controllo (le posizioni verticali del telefono non si toccano)", async () => {
    const { planSync } = await import("./device-layout-sync");
    const remote = { kind: "found" as const, layout: layout("2026-12-03T10:00:00Z", { a: "2" }) };
    expect(
      planSync({ remote, local: { a: "diverso" }, appliedRevision: "2026-12-03T10:00:00Z", landscape: false })
    ).toEqual({ kind: "wait" });
    expect(
      planSync({ remote, local: { a: "diverso" }, appliedRevision: "2026-12-03T10:00:00Z", landscape: true })
    ).toEqual({ kind: "wait" });
  });

  it("uguale a quella locale: si ricorda solo la data, le card non si ridisegnano", async () => {
    const { planSync } = await import("./device-layout-sync");
    const remote = { kind: "found" as const, layout: layout("2026-12-03T10:00:00Z", { a: "1" }) };
    expect(planSync({ remote, local: { a: "1" }, appliedRevision: null, landscape: true })).toEqual({
      kind: "remember",
      layout: remote.layout,
    });
  });

  it("dopo un ripristino (disposizione vuota) le card sistemate da sole diventano quelle di tutti", async () => {
    const { planSync } = await import("./device-layout-sync");
    const remote = { kind: "found" as const, layout: layout("2026-12-03T10:00:00Z", {}) };
    expect(
      planSync({ remote, local: { a: "1" }, appliedRevision: "2026-12-03T10:00:00Z", landscape: true })
    ).toEqual({ kind: "seed" });
    // Chi non l'ha ancora vista la adotta (e si svuota).
    expect(planSync({ remote, local: { a: "1" }, appliedRevision: null, landscape: true }).kind).toBe("apply");
    expect(
      planSync({ remote, local: { a: "1" }, appliedRevision: "2026-12-03T10:00:00Z", landscape: false })
    ).toEqual({ kind: "wait" });
  });
});
