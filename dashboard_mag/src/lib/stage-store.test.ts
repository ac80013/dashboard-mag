// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "dashboard.stage.current.v1";

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe("tela di questo dispositivo", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function load(initial: Record<string, string> = {}) {
    const storage = makeStorage(initial);
    vi.stubGlobal("window", { localStorage: storage });
    const store = await import("./stage-store");
    return { storage, store };
  }

  it("parte senza tela se non ce n'è una ricordata", async () => {
    const { store } = await load();
    expect(store.getStageState()).toEqual({ stage: null, hidden: false });
  });

  it("legge la tela ricordata", async () => {
    const { store } = await load({ [KEY]: JSON.stringify({ w: 1280, h: 800 }) });
    expect(store.getStageState().stage).toEqual({ w: 1280, h: 800 });
  });

  it("ignora una tela ricordata non valida (dati rovinati o in verticale)", async () => {
    const garbage = await load({ [KEY]: "{non json" });
    expect(garbage.store.getStageState().stage).toBeNull();
    const portrait = await load({ [KEY]: JSON.stringify({ w: 800, h: 1280 }) });
    expect(portrait.store.getStageState().stage).toBeNull();
  });

  it("imposta la tela, la ricorda e avvisa una volta sola", async () => {
    const { store, storage } = await load();
    const listener = vi.fn();
    store.subscribeStage(listener);
    store.setGlobalStage({ w: 1366, h: 768 });
    expect(store.getStageState().stage).toEqual({ w: 1366, h: 768 });
    expect(JSON.parse(storage.map.get(KEY)!)).toEqual({ w: 1366, h: 768 });
    expect(listener).toHaveBeenCalledTimes(1);
    // la stessa misura non cambia niente
    store.setGlobalStage({ w: 1366, h: 768 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("una tela nulla o non valida non cancella quella che c'è", async () => {
    const { store } = await load({ [KEY]: JSON.stringify({ w: 1280, h: 800 }) });
    store.setGlobalStage(null);
    store.setGlobalStage({ w: 100, h: 100 });
    store.setGlobalStage({ w: 800, h: 1280 });
    expect(store.getStageState().stage).toEqual({ w: 1280, h: 800 });
  });

  it("nasconde e mostra la pagina senza toccare la tela", async () => {
    const { store } = await load({ [KEY]: JSON.stringify({ w: 1280, h: 800 }) });
    const listener = vi.fn();
    store.subscribeStage(listener);
    store.setStageHidden(true);
    expect(store.getStageState()).toEqual({ stage: { w: 1280, h: 800 }, hidden: true });
    store.setStageHidden(true);
    store.setStageHidden(false);
    expect(store.getStageState().hidden).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("chi smette di ascoltare non viene più avvisato", async () => {
    const { store } = await load();
    const listener = vi.fn();
    const off = store.subscribeStage(listener);
    off();
    store.setGlobalStage({ w: 1280, h: 800 });
    expect(listener).not.toHaveBeenCalled();
  });

  it("per il server la tela è sempre vuota", async () => {
    const { store } = await load({ [KEY]: JSON.stringify({ w: 1280, h: 800 }) });
    expect(store.getServerStageState()).toEqual({ stage: null, hidden: false });
  });
});
