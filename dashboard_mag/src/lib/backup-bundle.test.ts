import { describe, expect, it } from "vitest";
import { BACKUP_APP, BACKUP_VERSION, buildBundle, parseBundle } from "./backup-bundle";

describe("backup-bundle", () => {
  const bundle = buildBundle({
    dashboards: [{ id: "d1", name: "Casa", theme: "auto", widgets: "[]", extra: "x", createdAt: new Date() }],
    roomDashboards: [{ areaId: "salotto", name: "Salotto", layout: null }],
    energyDashboards: [{ id: "e1", costPerKwh: 0.25, widgets: "[]" }],
    housePlan: { version: 1, rooms: [] },
  });

  it("tiene solo i campi noti", () => {
    expect(bundle.app).toBe(BACKUP_APP);
    expect(bundle.dashboards[0]).toEqual({ id: "d1", name: "Casa", theme: "auto", widgets: "[]" });
    expect(bundle.roomDashboards[0]).toEqual({ areaId: "salotto", name: "Salotto", layout: null });
    expect(bundle.energyDashboards[0]).toEqual({ id: "e1", widgets: "[]", costPerKwh: 0.25 });
  });

  it("riconosce un file valido dopo il giro JSON", () => {
    const parsed = parseBundle(JSON.parse(JSON.stringify(bundle)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.bundle.dashboards).toHaveLength(1);
  });

  it("rifiuta file di altre app o di versioni future", () => {
    expect(parseBundle({ app: "altro", version: 1 }).ok).toBe(false);
    expect(parseBundle(null).ok).toBe(false);
    expect(parseBundle({ app: BACKUP_APP, version: BACKUP_VERSION + 1 }).ok).toBe(false);
  });

  it("scarta righe senza id", () => {
    const parsed = parseBundle({ app: BACKUP_APP, version: 1, dashboards: [{ name: "senza id" }, { id: "ok", name: "ok" }] });
    expect(parsed.ok && parsed.bundle.dashboards.map((d) => d.id)).toEqual(["ok"]);
  });
});
