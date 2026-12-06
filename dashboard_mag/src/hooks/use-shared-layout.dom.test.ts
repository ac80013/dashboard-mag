/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stageMayGrowHere, useSharedLayout, type SharedLayoutState } from "./use-shared-layout";
import { layoutStorageKey } from "@/lib/floating-orientation-layout";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DASH = "dash1";
const LIGHT = `dashboard.floatingLightCardPosition.${DASH}.w1`;
const SENSOR = `dashboard.floatingSensorCardPosition.${DASH}.w2`;
const CLIMATE = `dashboard.floatingClimateCardPosition.${DASH}`;
const LEGACY = `dashboard.floatingTextCardPosition.${DASH}.w3`;
const STAGE = { w: 1104, h: 633 };
const ANDROID_APP =
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/130 Safari/537.36 Home Assistant/2026.11.1-full (Build: 6)";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/156 Safari/537.36";

const POSITIONS = {
  [LIGHT]: '{"left":96,"bottom":432}',
  [SENSOR]: '{"left":400,"bottom":160}',
  [CLIMATE]: '{"left":700,"bottom":48}',
  [LEGACY]: '{"left":16,"top":200}',
};

type Server = {
  record: { updatedAt: string; width: number; height: number; entries: Record<string, string> };
  puts: { width: number; height: number; entries: Record<string, string>; dashboardId: string }[];
  failPuts: number;
};

function fakeServer(entries: Record<string, string>): Server {
  return { record: { updatedAt: "v1", width: STAGE.w, height: STAGE.h, entries }, puts: [], failPuts: 0 };
}

function stubFetch(server: Server) {
  vi.stubGlobal("fetch", async (url: string, init?: { method?: string; body?: string }) => {
    if (init?.method === "PUT") {
      if (server.failPuts > 0) {
        server.failPuts -= 1;
        return { ok: false, status: 500, json: async () => ({}) };
      }
      const body = JSON.parse(init.body ?? "{}") as Server["puts"][number];
      server.puts.push(body);
      server.record = { updatedAt: `v${server.puts.length + 1}`, width: body.width, height: body.height, entries: body.entries };
      return { ok: true, status: 200, json: async () => ({ updatedAt: server.record.updatedAt }) };
    }
    void url;
    return { ok: true, status: 200, json: async () => ({ device: server.record }) };
  });
}

function seedMaster(active: "landscape" | "portrait" = "landscape") {
  window.localStorage.setItem(
    layoutStorageKey(DASH),
    JSON.stringify({
      v: 1,
      active,
      landscape: { ...POSITIONS },
      portrait: { [LIGHT]: '{"left":8,"bottom":900}' },
      portraitBron: "afgeleid",
      landscapeTop: 208,
      auto: { [LIGHT]: POSITIONS[LIGHT] },
    })
  );
}

describe("quale dispositivo allunga la tela", () => {
  it("schermo a tocco oppure l'app di Home Assistant; non un computer", () => {
    expect(stageMayGrowHere({ userAgent: DESKTOP, coarsePointer: true })).toBe(true);
    expect(stageMayGrowHere({ userAgent: ANDROID_APP, coarsePointer: false })).toBe(true);
    expect(stageMayGrowHere({ userAgent: DESKTOP, coarsePointer: false })).toBe(false);
  });
});

describe("tela più alta in modifica su un tablet", () => {
  let container: HTMLDivElement;
  let root: Root;
  let result: SharedLayoutState;
  let server: Server;
  let coarse = true;
  let userAgent = DESKTOP;

  type Props = { editMode: boolean; viewport: { width: number; height: number } | null };
  // Un solo componente, che si ridisegna con proprietà diverse: così lo stato dell'hook resta tra un passo e l'altro.
  function Probe(props: Props) {
    result = useSharedLayout({ dashboardId: DASH, editMode: props.editMode, viewport: props.viewport });
    return null;
  }
  const render = (props: Props) =>
    act(async () => {
      root.render(createElement(Probe, props));
      await Promise.resolve();
    });
  /** Fa passare il tempo: le attese del server, i controlli periodici. */
  const elapse = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T18:00:00Z"));
    coarse = true;
    userAgent = DESKTOP;
    window.localStorage.clear();
    for (const [key, value] of Object.entries(POSITIONS)) window.localStorage.setItem(key, value);
    seedMaster();
    server = fakeServer({ ...POSITIONS });
    stubFetch(server);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: coarse && query.includes("coarse"), media: query }));
    vi.spyOn(window.navigator, "userAgent", "get").mockImplementation(() => userAgent);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.body.innerHTML = "";
  });

  const TABLET_43 = { width: 1024, height: 768 }; // la tela diventa 1104×825: sotto di 192
  const GROWN = { w: 1104, h: 825 };
  const SHIFTED = {
    [LIGHT]: '{"left":96,"bottom":624}',
    [SENSOR]: '{"left":400,"bottom":352}',
    [CLIMATE]: '{"left":700,"bottom":240}',
    [LEGACY]: '{"left":16,"top":200}',
  };

  async function openThenEdit(viewport: Props["viewport"] = TABLET_43) {
    await render({ editMode: false, viewport });
    await elapse(100);
    expect(result.ready).toBe(true);
    expect(result.stage).toEqual(STAGE);
    await render({ editMode: true, viewport });
    await elapse(100);
  }

  it("la tela si allunga, le posizioni scendono della stessa misura e vanno sul server insieme", async () => {
    await openThenEdit();
    expect(server.puts).toHaveLength(1);
    expect(server.puts[0]).toMatchObject({ width: GROWN.w, height: GROWN.h, dashboardId: DASH });
    expect(server.puts[0].entries).toEqual(SHIFTED);
    // Qui: stesse posizioni, stessa tela, e le card si ridisegnano (revisione nuova)
    for (const [key, value] of Object.entries(SHIFTED)) expect(window.localStorage.getItem(key)).toBe(value);
    expect(result.stage).toEqual(GROWN);
    expect(result.revision).toBe(1);
    // Anche la parte orizzontale del registro del dispositivo segue; la verticale e la riga no
    const master = JSON.parse(window.localStorage.getItem(layoutStorageKey(DASH)) ?? "{}") as {
      landscape: Record<string, string>;
      auto: Record<string, string>;
      portrait: Record<string, string>;
      landscapeTop: number;
    };
    expect(master.landscape[LIGHT]).toBe(SHIFTED[LIGHT]);
    expect(master.auto[LIGHT]).toBe(SHIFTED[LIGHT]);
    expect(master.portrait[LIGHT]).toBe('{"left":8,"bottom":900}');
    expect(master.landscapeTop).toBe(208);
    // La tela ricordata e la data del server sono quelle nuove: al prossimo avvio non si riparte dalla vecchia
    expect(JSON.parse(window.localStorage.getItem(`dashboard.sharedLayoutStage.${DASH}`) ?? "null")).toEqual(GROWN);
    expect(window.localStorage.getItem(`dashboard.sharedLayoutRevision.${DASH}`)).toBe(server.record.updatedAt);
  });

  it("una card sta alla stessa distanza dall'alto di prima", async () => {
    await openThenEdit();
    // distanza dall'alto = altezza tela − bottom − altezza card (qui 100)
    const fromTop = (stageH: number, raw: string) => stageH - (JSON.parse(raw) as { bottom: number }).bottom - 100;
    for (const key of [LIGHT, SENSOR, CLIMATE]) {
      expect(fromTop(GROWN.h, window.localStorage.getItem(key) ?? "")).toBe(fromTop(STAGE.h, (POSITIONS as Record<string, string>)[key]));
    }
  });

  it("finito, non allunga di nuovo e non salva di nuovo", async () => {
    await openThenEdit();
    await elapse(20_000);
    expect(server.puts).toHaveLength(1);
    expect(result.stage).toEqual(GROWN);
    expect(result.revision).toBe(1);
    // Uscire e rientrare in modifica con lo stesso schermo non cambia niente
    await render({ editMode: false, viewport: TABLET_43 });
    await render({ editMode: true, viewport: TABLET_43 });
    await elapse(5_000);
    expect(server.puts).toHaveLength(1);
    expect(window.localStorage.getItem(LIGHT)).toBe(SHIFTED[LIGHT]);
  });

  it("uno spostamento fatto dopo viene salvato normalmente, sopra la tela nuova", async () => {
    await openThenEdit();
    window.localStorage.setItem(SENSOR, '{"left":416,"bottom":368}');
    await elapse(3_100);
    expect(server.puts).toHaveLength(2);
    expect(server.puts[1]).toMatchObject({ width: GROWN.w, height: GROWN.h });
    expect(server.puts[1].entries[SENSOR]).toBe('{"left":416,"bottom":368}');
  });

  it("fuori dalla modifica non cambia niente", async () => {
    await render({ editMode: false, viewport: TABLET_43 });
    await elapse(10_000);
    expect(server.puts).toHaveLength(0);
    expect(result.stage).toEqual(STAGE);
    expect(window.localStorage.getItem(LIGHT)).toBe(POSITIONS[LIGHT]);
  });

  it("su un computer (mouse) la tela non cambia, anche con la finestra alta", async () => {
    coarse = false;
    await openThenEdit();
    await elapse(10_000);
    expect(server.puts).toHaveLength(0);
    expect(result.stage).toEqual(STAGE);
    expect(window.localStorage.getItem(LIGHT)).toBe(POSITIONS[LIGHT]);
  });

  it("nell'app di Home Assistant si allunga anche se il sistema non dice «tocco»", async () => {
    coarse = false;
    userAgent = ANDROID_APP;
    await openThenEdit();
    expect(server.puts).toHaveLength(1);
    expect(result.stage).toEqual(GROWN);
  });

  it("uno schermo largo come la tela (o più) non la allunga", async () => {
    await openThenEdit({ width: 1920, height: 1080 });
    await elapse(10_000);
    expect(server.puts).toHaveLength(0);
    expect(result.stage).toEqual(STAGE);
  });

  it("uno schermo verticale non la allunga", async () => {
    await openThenEdit({ width: 768, height: 1024 });
    await elapse(10_000);
    expect(server.puts).toHaveLength(0);
    expect(result.stage).toEqual(STAGE);
    expect(window.localStorage.getItem(LIGHT)).toBe(POSITIONS[LIGHT]);
  });

  it("se il server non risponde qui non cambia niente, poi riprova da solo", async () => {
    server.failPuts = 1;
    await openThenEdit();
    expect(server.puts).toHaveLength(0);
    expect(result.stage).toEqual(STAGE);
    expect(result.revision).toBe(0);
    for (const [key, value] of Object.entries(POSITIONS)) expect(window.localStorage.getItem(key)).toBe(value);
    // Si aspetta un po' prima di riprovare, poi va a buon fine
    await elapse(12_000);
    expect(server.puts).toHaveLength(1);
    expect(server.puts[0].entries).toEqual(SHIFTED);
    expect(result.stage).toEqual(GROWN);
    for (const [key, value] of Object.entries(SHIFTED)) expect(window.localStorage.getItem(key)).toBe(value);
  });

  it("mentre lo schermo gira (registro «verticale») non tocca niente e riprova quando è orizzontale", async () => {
    seedMaster("portrait");
    await openThenEdit();
    await elapse(3_000);
    expect(server.puts).toHaveLength(0);
    expect(result.stage).toEqual(STAGE);
    for (const [key, value] of Object.entries(POSITIONS)) expect(window.localStorage.getItem(key)).toBe(value);
    seedMaster("landscape");
    await elapse(3_000);
    expect(server.puts).toHaveLength(1);
    expect(result.stage).toEqual(GROWN);
  });

  it("con un dito sulle card aspetta che si stacchi", async () => {
    await render({ editMode: false, viewport: TABLET_43 });
    await elapse(100);
    act(() => void window.dispatchEvent(new Event("pointerdown")));
    await render({ editMode: true, viewport: TABLET_43 });
    await elapse(3_100);
    expect(server.puts).toHaveLength(0);
    act(() => void window.dispatchEvent(new Event("pointerup")));
    await elapse(3_100);
    expect(server.puts).toHaveLength(1);
    expect(result.stage).toEqual(GROWN);
  });

  it("lo schermo si alza mentre si modifica (tastiera via, barra nascosta): la tela segue, ma non si accorcia", async () => {
    await openThenEdit({ width: 1024, height: 700 }); // 700·1104/1024 = 754 → 745 (sotto di 112)
    expect(result.stage).toEqual({ w: 1104, h: 745 });
    await render({ editMode: true, viewport: TABLET_43 });
    await elapse(3_100);
    expect(result.stage).toEqual(GROWN);
    // Lo schermo si abbassa di nuovo: la tela resta
    await render({ editMode: true, viewport: { width: 1024, height: 700 } });
    await elapse(5_000);
    expect(result.stage).toEqual(GROWN);
    expect(server.puts).toHaveLength(2);
    // Le posizioni sono scese in tutto 112 + 80 = 192
    expect(window.localStorage.getItem(LIGHT)).toBe(SHIFTED[LIGHT]);
  });

  it("senza una tela condivisa conosciuta (primo schermo) non allunga niente", async () => {
    server.record = { updatedAt: "", width: 0, height: 0, entries: {} };
    vi.stubGlobal("fetch", async (_url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === "PUT") {
        server.puts.push(JSON.parse(init.body ?? "{}") as Server["puts"][number]);
        return { ok: true, status: 200, json: async () => ({ updatedAt: "v-first" }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    await render({ editMode: false, viewport: TABLET_43 });
    await elapse(200);
    await render({ editMode: true, viewport: TABLET_43 });
    await elapse(5_000);
    // Il primo schermo fissa la tela com'è lui: nessuna crescita
    const grew = server.puts.some((put) => put.height !== TABLET_43.height || put.width !== TABLET_43.width);
    expect(grew).toBe(false);
  });
});
