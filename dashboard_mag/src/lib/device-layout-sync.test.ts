// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { layoutStorageKey } from "./floating-orientation-layout";

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const DASH = "dash1";
const LIGHT = `dashboard.floatingLightCardPosition.${DASH}.w1`;
const CLIMATE = `dashboard.floatingClimateCardPosition.${DASH}`;
const OTHER = "dashboard.floatingLightCardPosition.altra.w9";
const MASTER = layoutStorageKey(DASH);

describe("disposizione condivisa", () => {
  let store: ReturnType<typeof makeStorage>;

  beforeEach(() => {
    vi.resetModules();
    store = makeStorage();
    vi.stubGlobal("window", { localStorage: store, innerWidth: 1280, innerHeight: 800 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("condivide solo le posizioni di questa dashboard, non il registro verticale/orizzontale", async () => {
    const { isSharedKey } = await import("./device-layout-sync");
    expect(isSharedKey(LIGHT, DASH)).toBe(true);
    expect(isSharedKey(CLIMATE, DASH)).toBe(true);
    expect(isSharedKey(OTHER, DASH)).toBe(false);
    expect(isSharedKey(MASTER, DASH)).toBe(false);
    expect(isSharedKey(`dashboard.floatingLayout.portraitBelowFoldSeen`, DASH)).toBe(false);
    expect(isSharedKey("altra.chiave", DASH)).toBe(false);
  });

  it("raccoglie solo le chiavi di questa dashboard", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    store.setItem(OTHER, '{"left":1,"bottom":2}');
    store.setItem(MASTER, "{}");
    store.setItem("theme", "dark");
    const { collectEntries } = await import("./device-layout-sync");
    expect(collectEntries(DASH)).toEqual({ [LIGHT]: '{"left":16,"bottom":96}' });
  });

  it("adottare sostituisce le posizioni locali con quelle del server e azzera il registro del dispositivo", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    store.setItem(CLIMATE, '{"left":500,"bottom":300}');
    store.setItem(OTHER, '{"left":1,"bottom":2}');
    store.setItem(MASTER, '{"v":1}');
    const { applyEntries } = await import("./device-layout-sync");
    const changed = applyEntries(DASH, { [LIGHT]: '{"left":200,"bottom":400}' });
    expect(changed).toBe(true);
    expect(store.getItem(LIGHT)).toBe('{"left":200,"bottom":400}');
    // Non c'è sul server: sparisce da qui. Le altre dashboard non si toccano.
    expect(store.getItem(CLIMATE)).toBeNull();
    expect(store.getItem(OTHER)).toBe('{"left":1,"bottom":2}');
    expect(store.getItem(MASTER)).toBeNull();
  });

  it("adottare una disposizione uguale non cambia niente", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    store.setItem(MASTER, '{"v":1}');
    const { applyEntries } = await import("./device-layout-sync");
    expect(applyEntries(DASH, { [LIGHT]: '{"left":16,"bottom":96}' })).toBe(false);
    expect(store.getItem(MASTER)).toBe('{"v":1}');
  });

  it("ignora dal server le chiavi di un'altra dashboard e il registro del dispositivo", async () => {
    const { applyEntries } = await import("./device-layout-sync");
    applyEntries(DASH, { [LIGHT]: "a", [OTHER]: "b", [MASTER]: "c" });
    expect(store.getItem(LIGHT)).toBe("a");
    expect(store.getItem(OTHER)).toBeNull();
    expect(store.getItem(MASTER)).toBeNull();
  });
});

describe("lettura e scrittura sul server", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("la tela è la misura salvata insieme alla disposizione", async () => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        device: { updatedAt: "2026-12-03T10:00:00Z", width: 1280, height: 800, entries: { a: "1" } },
      }),
    }));
    const { fetchSharedLayout } = await import("./device-layout-sync");
    const result = await fetchSharedLayout("dash1");
    expect(result).toEqual({
      kind: "found",
      layout: { updatedAt: "2026-12-03T10:00:00Z", stage: { w: 1280, h: 800 }, entries: { a: "1" } },
    });
  });

  it("una versione vecchia senza misura valida dà una tela vuota, che il primo schermo orizzontale fissa", async () => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      status: 200,
      json: async () => ({ device: { updatedAt: "x", width: 0, height: 0, entries: {} } }),
    }));
    const { fetchSharedLayout } = await import("./device-layout-sync");
    const result = await fetchSharedLayout("dash1");
    expect(result.kind === "found" && result.layout.stage).toBeNull();
  });

  it("404 vuol dire che non c'è ancora una disposizione; un errore non si scambia per «niente»", async () => {
    vi.stubGlobal("window", { localStorage: makeStorage() });
    const { fetchSharedLayout } = await import("./device-layout-sync");
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 404, json: async () => ({}) }));
    expect(await fetchSharedLayout("dash1")).toEqual({ kind: "none" });
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 500, json: async () => ({}) }));
    expect(await fetchSharedLayout("dash1")).toEqual({ kind: "error" });
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect(await fetchSharedLayout("dash1")).toEqual({ kind: "error" });
  });

  it("pubblica le posizioni con la misura della tela", async () => {
    const store = makeStorage({ [LIGHT]: '{"left":16,"bottom":96}', [OTHER]: "x" });
    vi.stubGlobal("window", { localStorage: store });
    let body: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      body = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ ok: true, updatedAt: "2026-12-03T10:00:00Z" }) };
    });
    const { publishSharedLayout } = await import("./device-layout-sync");
    const at = await publishSharedLayout(DASH, { w: 1280, h: 800 });
    expect(at).toBe("2026-12-03T10:00:00Z");
    expect(body).toMatchObject({
      id: "shared-dash1",
      width: 1280,
      height: 800,
      dashboardId: DASH,
      entries: { [LIGHT]: '{"left":16,"bottom":96}' },
    });
  });

  it("il ripristino pubblica una disposizione vuota col riferimento di questo schermo e svuota questo dispositivo", async () => {
    const store = makeStorage({ [LIGHT]: '{"left":16,"bottom":96}', [MASTER]: "{}" });
    vi.stubGlobal("window", { localStorage: store, innerWidth: 1920, innerHeight: 1080 });
    let body: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      body = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ ok: true, updatedAt: "2026-12-03T11:00:00Z" }) };
    });
    const { resetSharedLayout, readAppliedRevision, readStageCache } = await import("./device-layout-sync");
    expect(await resetSharedLayout(DASH)).toBe(true);
    expect(body).toMatchObject({ id: "shared-dash1", width: 1920, height: 1080, entries: {} });
    expect(store.getItem(LIGHT)).toBeNull();
    expect(store.getItem(MASTER)).toBeNull();
    expect(readAppliedRevision(DASH)).toBe("2026-12-03T11:00:00Z");
    expect(readStageCache(DASH)).toEqual({ w: 1920, h: 1080 });
  });

  it("il ripristino da un telefono in verticale tiene la tela di prima", async () => {
    const store = makeStorage();
    vi.stubGlobal("window", { localStorage: store, innerWidth: 390, innerHeight: 844 });
    let body: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      body = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ ok: true, updatedAt: "t" }) };
    });
    const { resetSharedLayout, writeStageCache } = await import("./device-layout-sync");
    writeStageCache(DASH, { w: 1280, h: 800 });
    expect(await resetSharedLayout(DASH)).toBe(true);
    expect(body).toMatchObject({ width: 1280, height: 800, entries: {} });
  });
});

describe("tela più alta: le posizioni seguono", () => {
  let store: ReturnType<typeof makeStorage>;

  beforeEach(() => {
    vi.resetModules();
    store = makeStorage();
    vi.stubGlobal("window", { localStorage: store, innerWidth: 1280, innerHeight: 800 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function master(extra: Record<string, unknown> = {}) {
    return JSON.stringify({
      v: 1,
      active: "landscape",
      landscape: { [LIGHT]: '{"left":16,"bottom":96}' },
      portrait: { [LIGHT]: '{"left":8,"bottom":500}' },
      portraitBron: "afgeleid",
      landscapeTop: 208,
      auto: { [LIGHT]: '{"left":16,"bottom":96}' },
      ...extra,
    });
  }

  it("una posizione scende della stessa misura e il resto del valore resta com'è", async () => {
    const { shiftPositionValue } = await import("./device-layout-sync");
    expect(shiftPositionValue('{"left":16,"bottom":96}', 112)).toBe('{"left":16,"bottom":208}');
    expect(shiftPositionValue('{"left":16,"bottom":-32}', 112)).toBe('{"left":16,"bottom":80}');
    // Altri campi e il loro ordine non si toccano
    expect(shiftPositionValue('{"left":1,"bottom":2,"scale":1.2}', 16)).toBe('{"left":1,"bottom":18,"scale":1.2}');
    expect(shiftPositionValue('{"bottom":2,"left":1}', 16)).toBe('{"bottom":18,"left":1}');
  });

  it("quello che non si capisce o è ancorato in alto non si tocca", async () => {
    const { shiftPositionValue } = await import("./device-layout-sync");
    // Posizione vecchia ancorata in alto: scendendo la tela resta dov'è
    expect(shiftPositionValue('{"left":16,"top":200}', 112)).toBe('{"left":16,"top":200}');
    expect(shiftPositionValue("non json", 112)).toBe("non json");
    expect(shiftPositionValue("[1,2]", 112)).toBe("[1,2]");
    expect(shiftPositionValue("null", 112)).toBe("null");
    expect(shiftPositionValue('{"left":"16","bottom":96}', 112)).toBe('{"left":"16","bottom":96}');
    expect(shiftPositionValue('{"left":16,"bottom":"96"}', 112)).toBe('{"left":16,"bottom":"96"}');
    expect(shiftPositionValue('{"left":16,"bottom":96}', 0)).toBe('{"left":16,"bottom":96}');
    expect(shiftPositionValue('{"left":16,"bottom":96}', Number.NaN)).toBe('{"left":16,"bottom":96}');
  });

  it("scendere e risalire della stessa misura riporta le posizioni com'erano", async () => {
    const { shiftPositionMap } = await import("./device-layout-sync");
    const start = { a: '{"left":16,"bottom":96}', b: '{"left":400,"bottom":-16}', c: "x" };
    expect(shiftPositionMap(shiftPositionMap(start, 192), -192)).toEqual(start);
  });

  it("sposta le chiavi di questa dashboard e il registro orizzontale, non quello verticale né le altre dashboard", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    store.setItem(CLIMATE, '{"left":500,"bottom":300}');
    store.setItem(OTHER, '{"left":1,"bottom":2}');
    store.setItem(MASTER, master());
    const { shiftLandscapeDown } = await import("./device-layout-sync");
    expect(shiftLandscapeDown(DASH, 112)).toBe(true);
    expect(store.getItem(LIGHT)).toBe('{"left":16,"bottom":208}');
    expect(store.getItem(CLIMATE)).toBe('{"left":500,"bottom":412}');
    expect(store.getItem(OTHER)).toBe('{"left":1,"bottom":2}');
    const saved = JSON.parse(store.getItem(MASTER) ?? "{}") as {
      landscape: Record<string, string>;
      auto: Record<string, string>;
      portrait: Record<string, string>;
      landscapeTop: number;
      active: string;
    };
    expect(saved.landscape[LIGHT]).toBe('{"left":16,"bottom":208}');
    // «Automatica» resta automatica: stessa stringa delle chiavi
    expect(saved.auto[LIGHT]).toBe(store.getItem(LIGHT));
    // Il telefono ha la sua misura: non si sposta. La riga dell'intestazione è dall'alto: non cambia.
    expect(saved.portrait[LIGHT]).toBe('{"left":8,"bottom":500}');
    expect(saved.landscapeTop).toBe(208);
    expect(saved.active).toBe("landscape");
  });

  it("senza registro sposta comunque le chiavi", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    const { shiftLandscapeDown } = await import("./device-layout-sync");
    expect(shiftLandscapeDown(DASH, 48)).toBe(true);
    expect(store.getItem(LIGHT)).toBe('{"left":16,"bottom":144}');
    expect(store.getItem(MASTER)).toBeNull();
  });

  it("se è in uso la disposizione verticale (lo schermo sta girando) non tocca niente e lo dice", async () => {
    store.setItem(LIGHT, '{"left":8,"bottom":500}');
    store.setItem(MASTER, master({ active: "portrait" }));
    const before = store.getItem(MASTER);
    const { shiftLandscapeDown, landscapeKeysAreLive } = await import("./device-layout-sync");
    expect(landscapeKeysAreLive(DASH)).toBe(false);
    expect(shiftLandscapeDown(DASH, 112)).toBe(false);
    expect(store.getItem(LIGHT)).toBe('{"left":8,"bottom":500}');
    expect(store.getItem(MASTER)).toBe(before);
  });

  it("le chiavi orizzontali sono quelle in uso quando manca il registro o dice orizzontale", async () => {
    const { landscapeKeysAreLive } = await import("./device-layout-sync");
    expect(landscapeKeysAreLive(DASH)).toBe(true);
    store.setItem(MASTER, master());
    expect(landscapeKeysAreLive(DASH)).toBe(true);
    expect(landscapeKeysAreLive("")).toBe(false);
  });

  it("spostamento nullo: fatto, e non cambia niente", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    store.setItem(MASTER, master());
    const before = store.getItem(MASTER);
    const { shiftLandscapeDown } = await import("./device-layout-sync");
    expect(shiftLandscapeDown(DASH, 0)).toBe(true);
    expect(store.getItem(LIGHT)).toBe('{"left":16,"bottom":96}');
    expect(store.getItem(MASTER)).toBe(before);
  });

  it("le posizioni che si pubblicano sono quelle spostate, con la tela nuova", async () => {
    store.setItem(LIGHT, '{"left":16,"bottom":96}');
    store.setItem(OTHER, "x");
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
      calls.push({ url, body: JSON.parse(init?.body ?? "{}") as Record<string, unknown> });
      return { ok: true, status: 200, json: async () => ({ updatedAt: "2026-12-03T18:00:00Z" }) };
    });
    const { collectEntries, publishSharedLayout, shiftPositionMap } = await import("./device-layout-sync");
    const entries = shiftPositionMap(collectEntries(DASH), 112);
    const savedAt = await publishSharedLayout(DASH, { w: 1104, h: 745 }, entries);
    expect(savedAt).toBe("2026-12-03T18:00:00Z");
    expect(calls[0].body).toMatchObject({
      width: 1104,
      height: 745,
      dashboardId: DASH,
      entries: { [LIGHT]: '{"left":16,"bottom":208}' },
    });
    // Finora in questo dispositivo non è cambiato niente: si adotta solo dopo il salvataggio
    expect(store.getItem(LIGHT)).toBe('{"left":16,"bottom":96}');
  });
});
