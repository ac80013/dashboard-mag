/**
 * La tela che si allunga fino al bordo basso del tablet, provata in un Chrome vero.
 *
 * Qui girano i veri `useSharedLayout` e `useFloatingOrientation` (vedi `stage-grow.harness.tsx`), con un server finto
 * che ricorda la disposizione tra una pagina e l'altra. Si controlla quello che conta per chi guarda lo schermo:
 *  - un tablet con la tela più bassa dello schermo, entrando in modifica, la allunga fino in fondo;
 *  - le card (messe da sole o trascinate) restano alla stessa distanza dall'alto, nessuna si sovrappone o sparisce;
 *  - il server riceve tela e posizioni insieme, una volta sola, e un altro schermo vede le card nello stesso punto;
 *  - un computer con il mouse, o un tablet che non è in modifica, non cambia la tela di nessuno.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";
import WebSocket from "ws";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const CHROME = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((candidate): candidate is string => typeof candidate === "string" && existsSync(candidate));

const COMPANION_UA =
  "Mozilla/5.0 (Linux; Android 14; SM-X710 Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Safari/537.36 Home Assistant/2026.12.0-full (Android 14; SM-X710)";

/** Misura della tela di partenza: quella dello schermo che crea la disposizione. */
const SEED = { width: 1104, height: 633 };
/** Tablet in orizzontale (4:3). */
const TABLET = { width: 1024, height: 768 };
/** Quello che il tablet deve ottenere: tela alta come lo schermo (1104 × 768 / 1024 = 828, a passi di 16). */
const GROWN_HEIGHT = 825;
const DELTA = GROWN_HEIGHT - SEED.height;
/** Sotto l'intestazione dell'harness (barra 64 + titolo 128). */
const HEADING_BOTTOM = 192;

type Tile = { id: string; left: number; top: number; w: number; h: number };
type ServerRecord = { updatedAt: string; width: number; height: number; entries: { [key: string]: string } };
type Master = {
  active?: string;
  landscape?: { [key: string]: string };
  auto?: { [key: string]: string };
  landscapeTop?: number;
} | null;
type Snapshot = {
  stage: string;
  revision: number;
  scale: number;
  viewport: [number, number];
  stageRect: { top: number; bottom: number; height: number };
  tiles: Tile[];
  keys: { [key: string]: string };
  master: Master;
  server: ServerRecord | null;
  puts: number;
  overlaps: string[];
  withheld: string[];
  mounts: { [id: string]: number };
};

class Cdp {
  private next = 1;
  private pending = new Map<number, { method: string; resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  sessionId = "";
  private listeners = new Map<string, Array<(params: unknown, sessionId?: string) => void>>();
  readonly events: string[] = [];

  constructor(private ws: WebSocket) {
    ws.on("message", (data) => {
      const msg = JSON.parse(String(data)) as {
        id?: number;
        method?: string;
        sessionId?: string;
        params?: { exceptionDetails?: { text?: string; exception?: { description?: string } } };
        result?: unknown;
        error?: unknown;
      };
      if (msg.method) {
        if (msg.method === "Runtime.exceptionThrown") {
          const details = msg.params?.exceptionDetails;
          this.events.push(details?.exception?.description || details?.text || msg.method);
        }
        for (const listener of this.listeners.get(msg.method) ?? []) listener(msg.params, msg.sessionId);
      }
      if (!msg.id || !this.pending.has(msg.id)) return;
      const waiter = this.pending.get(msg.id)!;
      this.pending.delete(msg.id);
      if (msg.error) waiter.reject(new Error(`${waiter.method}: ${JSON.stringify(msg.error)}`));
      else waiter.resolve(msg.result);
    });
  }

  wait(method: string): Promise<void> {
    return new Promise((resolve) => {
      const list = this.listeners.get(method) ?? [];
      list.push((_params, eventSession) => {
        if (this.sessionId && eventSession !== this.sessionId) return;
        resolve();
      });
      this.listeners.set(method, list);
    });
  }

  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<unknown> {
    const id = this.next++;
    const payload = JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { method, resolve, reject });
      this.ws.send(payload);
    });
  }
}

type Session = { send: Cdp["send"]; wait: Cdp["wait"]; errors: string[] };

async function withChrome<T>(run: (session: Session) => Promise<T>): Promise<T> {
  if (!CHROME) throw new Error("Chrome is not installed");
  const profile = await mkdtemp(path.join(tmpdir(), "stage-grow-chrome-"));
  const chrome: ChildProcess = spawn(
    CHROME,
    ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
    { detached: true, stdio: ["ignore", "pipe", "pipe"] }
  );
  let stderr = "";
  const port = await new Promise<string>((resolve, reject) => {
    chrome.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
      const match = stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) resolve(match[1]);
    });
    chrome.once("error", () => reject(new Error("chrome failed to start")));
    chrome.once("exit", () => reject(new Error(`chrome exited before DevTools: ${stderr.slice(0, 400)}`)));
  });
  try {
    const version = (await fetch(`http://127.0.0.1:${port}/json/version`).then((response) => response.json())) as {
      webSocketDebuggerUrl: string;
    };
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once("open", () => resolve());
      ws.once("error", () => reject(new Error("devtools websocket failed")));
    });
    const cdp = new Cdp(ws);
    const { targetId } = (await cdp.send("Target.createTarget", { url: "about:blank" })) as { targetId: string };
    const { sessionId } = (await cdp.send("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
    cdp.sessionId = sessionId;
    const send: Cdp["send"] = (method, params) => cdp.send(method, params, sessionId);
    await send("Page.enable");
    await send("Runtime.enable");
    try {
      return await run({ send, wait: (method) => cdp.wait(method), errors: cdp.events });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`${detail}\n${cdp.events.join("\n")}`);
    } finally {
      ws.close();
    }
  } finally {
    if (chrome.pid) {
      try {
        process.kill(-chrome.pid, "SIGKILL");
      } catch {
        chrome.kill("SIGKILL");
      }
    }
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

function waitFor(expression: string, timeoutMs = 10_000): string {
  return `new Promise((resolve, reject) => {
    const started = performance.now();
    const tick = () => {
      let value = false;
      try { value = (${expression}); } catch (error) { value = false; }
      if (value) resolve(true);
      else if (performance.now() - started > ${timeoutMs}) reject(new Error("timed out waiting for " + ${JSON.stringify(expression)}));
      else setTimeout(tick, 50);
    };
    tick();
  })`;
}

async function evaluate<T>(send: Cdp["send"], expression: string): Promise<T> {
  const evaluated = (await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    silent: true,
  })) as {
    result?: { value?: T };
    exceptionDetails?: unknown;
  };
  if (evaluated.exceptionDetails) throw new Error(JSON.stringify(evaluated.exceptionDetails));
  return evaluated.result?.value as T;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Device = { width: number; height: number; userAgent: string; touch: boolean };

async function useDevice(send: Cdp["send"], device: Device): Promise<void> {
  await send("Emulation.setDeviceMetricsOverride", {
    width: device.width,
    height: device.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Emulation.setUserAgentOverride", { userAgent: device.userAgent });
  await send("Emulation.setTouchEmulationEnabled", { enabled: device.touch, maxTouchPoints: device.touch ? 5 : 1 });
}

const snap = (send: Cdp["send"]) => evaluate<Snapshot>(send, "window.__snapshot()");
/** Aspetta una condizione nella pagina; se non arriva, dice com'era la pagina. */
async function until(send: Cdp["send"], expression: string, timeoutMs = 15_000): Promise<void> {
  try {
    await evaluate(send, waitFor(expression, timeoutMs));
  } catch (error) {
    const state = await evaluate<string>(
      send,
      `JSON.stringify({ data: { ...document.documentElement.dataset }, boot: window.__boot, snapshot: window.__snapshot ? window.__snapshot() : null })`
    ).catch(() => "pagina non leggibile");
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n${state}`);
  }
}

/** Aspetta che le card siano tutte al loro posto. */
const settled = (send: Cdp["send"], timeoutMs = 15_000) =>
  until(send, `document.documentElement.dataset.settled === "1"`, timeoutMs);

function describeTiles(snapshot: Snapshot): string {
  return snapshot.tiles.map((tile) => `${tile.id}@${Math.round(tile.left)},${Math.round(tile.top)}`).join(" ");
}

/** Stesso posto sulla tela (a meno di mezzo pixel): per l'utente la card non si è mossa. */
function expectSamePlaces(actual: Snapshot, expected: Snapshot, label: string) {
  expect(actual.tiles.map((tile) => tile.id), `${label}: card presenti`).toEqual(expected.tiles.map((tile) => tile.id));
  for (const tile of expected.tiles) {
    const found = actual.tiles.find((candidate) => candidate.id === tile.id);
    const where = `${label}: ${tile.id}\n  atteso ${describeTiles(expected)}\n  trovato ${describeTiles(actual)}`;
    expect(found, where).toBeDefined();
    if (!found) continue;
    expect(Math.abs(found.top - tile.top), `${where} (alto)`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(found.left - tile.left), `${where} (sinistra)`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(found.w - tile.w), `${where} (larghezza)`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(found.h - tile.h), `${where} (altezza)`).toBeLessThanOrEqual(0.5);
  }
}

function expectInsideStage(snapshot: Snapshot, label: string) {
  const [w, h] = snapshot.stage.split("x").map(Number);
  for (const tile of snapshot.tiles) {
    const where = `${label}: ${tile.id} ${Math.round(tile.left)},${Math.round(tile.top)} ${tile.w}x${tile.h} in tela ${snapshot.stage}`;
    expect(tile.left, where).toBeGreaterThanOrEqual(-0.5);
    expect(tile.top, where).toBeGreaterThanOrEqual(HEADING_BOTTOM - 0.5);
    expect(tile.left + tile.w, where).toBeLessThanOrEqual(w + 0.5);
    expect(tile.top + tile.h, where).toBeLessThanOrEqual(h + 0.5);
  }
}

function parsePosition(raw: string): { left: number; bottom: number } {
  return JSON.parse(raw) as { left: number; bottom: number };
}

describe.skipIf(!CHROME)("la tela si allunga fino al bordo basso del tablet (Chrome vero)", () => {
  let htmlDir = "";
  let page = "";

  const open = async ({ send, wait }: Session, query: string) => {
    const loaded = wait("Page.loadEventFired");
    await send("Page.navigate", { url: `file://${page}?${query}` });
    await loaded;
    const boot = await evaluate<string>(send, `window.__boot || ""`);
    if (boot) throw new Error(boot);
  };

  beforeAll(async () => {
    htmlDir = await mkdtemp(path.join(tmpdir(), "stage-grow-html-"));
    const bundle = path.join(htmlDir, "harness.js");
    await build({
      entryPoints: [path.join(process.cwd(), "src/hooks/stage-grow.harness.tsx")],
      bundle: true,
      format: "iife",
      outfile: bundle,
      platform: "browser",
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "silent",
      plugins: [
        {
          name: "at-alias",
          setup(pluginBuild) {
            const isFile = (candidate: string) => {
              try {
                return statSync(candidate).isFile();
              } catch {
                return false;
              }
            };
            pluginBuild.onResolve({ filter: /^@\// }, (args) => {
              const base = path.join(process.cwd(), "src", args.path.slice(2));
              const file = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`].find(isFile);
              const index = file ?? [`${base}/index.ts`, `${base}/index.tsx`, `${base}/index.js`].find(isFile);
              return { path: index ?? base };
            });
          },
        },
      ],
    });
    page = path.join(htmlDir, "index.html");
    await writeFile(
      page,
      `<!doctype html><html><head><meta charset="utf-8" /><script>window.__boot="";window.addEventListener("error",function(event){window.__boot=String(event.message)+"\\n"+String(event.error&&event.error.stack||"").slice(0,1500);});</script></head><body style="margin:0;background:#000"><div id="root"></div><script src="harness.js"></script></body></html>`
    );
  }, 60_000);

  afterAll(async () => {
    if (htmlDir) await rm(htmlDir, { recursive: true, force: true }).catch(() => {});
  });

  it("un tablet in modifica la allunga senza muovere le card; gli altri schermi non la cambiano", async () => {
    await withChrome(async (session) => {
      const { send } = session;
      const desktopUa = await evaluate<string>(send, "navigator.userAgent");
      const desktop = (size: { width: number; height: number }): Device => ({ ...size, userAgent: desktopUa, touch: false });
      const tablet = (size: { width: number; height: number }): Device => ({ ...size, userAgent: COMPANION_UA, touch: true });

      // ---- A. Il primo schermo orizzontale crea la disposizione: tela 1104 × 633 sul server. ----
      await useDevice(send, desktop(SEED));
      await open(session, "fresh=1");
      await settled(send);
      // La prima disposizione va sul server dopo qualche secondo (SETTLE_MS).
      await until(send, `localStorage.getItem("__server") !== null`, 20_000);
      const seeded = await snap(send);
      expect(seeded.stage).toBe(`${SEED.width}x${SEED.height}`);
      expect(seeded.server?.width).toBe(SEED.width);
      expect(seeded.server?.height).toBe(SEED.height);
      expect(seeded.tiles, describeTiles(seeded)).toHaveLength(9);
      expect(seeded.withheld).toEqual([]);
      expect(seeded.overlaps).toEqual([]);
      expectInsideStage(seeded, "disposizione iniziale");

      // Si trascinano due card: due luci si scambiano di posto, un sensore va in basso a sinistra, sotto gli altri, e lascia un buco.
      // Da qui in poi sono scelte dell'utente, non automatiche; gli altri sensori restano dove li ha messi la tela.
      await evaluate(send, `window.__setEdit(true)`);
      await until(send, `document.documentElement.dataset.edit === "1"`);
      await evaluate(send, `(() => {
        const read = (id) => {
          const key = Object.keys(localStorage).find((name) => name.startsWith("dashboard.floating") && name.endsWith("." + id));
          return JSON.parse(localStorage.getItem(key));
        };
        const swap = (a, b) => {
          const first = read(a);
          const second = read(b);
          window.__drag(a, second.left, second.bottom);
          window.__drag(b, first.left, first.bottom);
        };
        window.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        swap("lamp1", "lamp5");
        window.__drag("sensor2", 96, 0);
        window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      })()`);
      // In modifica ogni spostamento va sul server da solo: aspetto che sia arrivato.
      await until(send, `(() => {
          const server = JSON.parse(localStorage.getItem("__server"));
          const keys = Object.keys(localStorage).filter((name) => name.startsWith("dashboard.floating") && name.includes("grow1") && !name.startsWith("dashboard.floatingLayout."));
          return keys.length === 9 && keys.every((name) => server.entries[name] === localStorage.getItem(name));
        })()`, 15_000
      );
      await evaluate(send, `window.__save()`);
      await until(send, `document.documentElement.dataset.edit === ""`);
      await pause(300);
      const base = await snap(send);
      expect(base.stage).toBe(`${SEED.width}x${SEED.height}`);
      expect(base.server?.height).toBe(SEED.height);
      expect(base.overlaps).toEqual([]);
      expectInsideStage(base, "dopo il trascinamento");
      const lamp1 = base.tiles.find((tile) => tile.id === "lamp1");
      const lamp1Before = seeded.tiles.find((tile) => tile.id === "lamp1");
      expect(lamp1 && lamp1Before && (lamp1.left !== lamp1Before.left || lamp1.top !== lamp1Before.top), "lamp1 è stata spostata").toBe(true);
      const sensor2 = base.tiles.find((tile) => tile.id === "sensor2");
      expect(sensor2 && Math.round(sensor2.left) === 96 && sensor2.top > 520, "sensor2 è in basso a sinistra").toBe(true);
      // Gli altri sensori non si sono mossi per colpa del buco: sono ancora dove li aveva messi la tela.
      for (const id of ["sensor1", "sensor3"]) {
        const now = base.tiles.find((tile) => tile.id === id);
        const was = seeded.tiles.find((tile) => tile.id === id);
        expect(now && was && Math.abs(now.left - was.left) < 0.5 && Math.abs(now.top - was.top) < 0.5, `${id} è rimasto dov'era`).toBe(true);
      }

      // ---- B. Un computer con il mouse, anche con la finestra 4:3, non cambia la tela di tutti. ----
      await useDevice(send, desktop(TABLET));
      await open(session, "keep=1");
      await settled(send);
      expect(await evaluate<boolean>(send, `matchMedia("(pointer: coarse)").matches`), "computer: puntatore preciso").toBe(false);
      const deskView = await snap(send);
      expect(deskView.stage).toBe(`${SEED.width}x${SEED.height}`);
      expectSamePlaces(deskView, base, "computer, solo guardare");
      await evaluate(send, `window.__setEdit(true)`);
      await pause(3600);
      const deskEdit = await snap(send);
      expect(deskEdit.stage, "il mouse non allunga la tela").toBe(`${SEED.width}x${SEED.height}`);
      expect(deskEdit.puts).toBe(base.puts);
      expect(deskEdit.revision).toBe(deskView.revision);
      expect(deskEdit.server?.height).toBe(SEED.height);
      expectSamePlaces(deskEdit, base, "computer in modifica");
      await evaluate(send, `window.__save()`);
      await until(send, `document.documentElement.dataset.edit === ""`);

      // ---- C. Il tablet (app di Home Assistant): guardando, la tela resta com'è e sotto c'è il vuoto. ----
      await useDevice(send, tablet(TABLET));
      await open(session, "keep=1");
      await settled(send);
      const before = await snap(send);
      expect(before.stage).toBe(`${SEED.width}x${SEED.height}`);
      expect(before.viewport).toEqual([TABLET.width, TABLET.height]);
      // Il vuoto che si vede nell'app: la tela finisce ben prima del bordo dello schermo.
      expect(TABLET.height - before.stageRect.bottom, "vuoto sotto la tela").toBeGreaterThan(150);
      expectSamePlaces(before, base, "tablet, solo guardare");
      expect(before.puts).toBe(base.puts);
      expect(before.master?.landscapeTop, "riga sul tablet").toBe(base.master?.landscapeTop);

      // Entrando in modifica la tela si allunga fino in fondo.
      await evaluate(send, `window.__clearWrites()`);
      await evaluate(send, `window.__setEdit(true)`);
      await until(send, `document.documentElement.dataset.stage === "${SEED.width}x${GROWN_HEIGHT}" && document.documentElement.dataset.settled === "1"`, 20_000
      );
      const grown = await snap(send);
      const writes = await evaluate<Array<{ op: string; key: string; value: string | null }>>(send, "window.__writes()");
      expect(grown.stage).toBe(`${SEED.width}x${GROWN_HEIGHT}`);
      expect(grown.revision, "le card si ridisegnano una volta sola").toBe(before.revision + 1);
      // Ogni card si ridisegna una volta sola: niente card che spariscono e tornano per un attimo.
      for (const tile of grown.tiles) {
        expect(grown.mounts[tile.id] - before.mounts[tile.id], `${tile.id}: ridisegnata una volta`).toBe(1);
      }
      // Le posizioni si scrivono una volta sola, già quelle giuste: niente cancellazioni e niente card rimesse a posto da capo.
      expect(writes.filter((write) => write.op === "remove"), "nessuna posizione cancellata").toEqual([]);
      for (const key of Object.keys(before.keys)) {
        const mine = writes.filter((write) => write.op === "set" && write.key === key);
        expect(mine.map((write) => write.value), `scritture di ${key}`).toEqual([grown.keys[key]]);
      }
      // Nessuna card si è mossa rispetto all'alto, nessuna si sovrappone o sparisce.
      expectSamePlaces(grown, before, "dopo l'allungamento");
      expect(grown.tiles).toHaveLength(9);
      expect(grown.withheld).toEqual([]);
      expect(grown.overlaps).toEqual([]);
      expectInsideStage(grown, "dopo l'allungamento");
      // Lo schermo è pieno: la tela arriva (a meno di qualche pixel) al bordo basso.
      expect(TABLET.height - grown.stageRect.bottom, "vuoto sotto la tela dopo l'allungamento").toBeLessThanOrEqual(4);
      expect(grown.stageRect.bottom).toBeLessThanOrEqual(TABLET.height + 1);
      // Ogni posizione salvata (automatica o trascinata) è scesa della stessa misura, a sinistra non cambia niente.
      expect(Object.keys(grown.keys).sort()).toEqual(Object.keys(before.keys).sort());
      for (const key of Object.keys(before.keys)) {
        const was = parsePosition(before.keys[key]);
        const now = parsePosition(grown.keys[key]);
        expect(now.left, key).toBe(was.left);
        expect(now.bottom, key).toBe(was.bottom + DELTA);
      }
      // Il registro di questo schermo segue: la riga dell'intestazione è la stessa, le posizioni automatiche scendono.
      expect(grown.master?.active).toBe("landscape");
      expect(grown.master?.landscapeTop).toBe(before.master?.landscapeTop);
      for (const [key, raw] of Object.entries(before.master?.auto ?? {})) {
        expect(grown.master?.auto?.[key], `auto ${key}`).toBe(JSON.stringify({ ...parsePosition(raw), bottom: parsePosition(raw).bottom + DELTA }));
      }
      for (const key of Object.keys(grown.keys)) expect(grown.master?.landscape?.[key], `registro ${key}`).toBe(grown.keys[key]);
      // Il server ha tela e posizioni nuove insieme, in un solo salvataggio.
      expect(grown.server?.width).toBe(SEED.width);
      expect(grown.server?.height).toBe(GROWN_HEIGHT);
      expect(grown.server?.entries).toEqual(grown.keys);
      expect(grown.puts, "un solo salvataggio").toBe(before.puts + 1);

      // Non si ripete: passano due controlli del salvataggio automatico e non cambia niente.
      await pause(3600);
      const calm = await snap(send);
      expect(calm.stage).toBe(grown.stage);
      expect(calm.revision).toBe(grown.revision);
      expect(calm.puts, "nessun salvataggio in più").toBe(grown.puts);
      expect(calm.keys).toEqual(grown.keys);
      expectSamePlaces(calm, before, "a riposo in modifica");

      // Un'altra misura dello schermo (barra di Home Assistant che torna, tastiera) non accorcia mai la tela.
      await useDevice(send, tablet({ width: TABLET.width, height: 700 }));
      await until(send, `window.innerHeight === 700`);
      await pause(2200);
      const shorter = await snap(send);
      expect(shorter.stage, "la tela non si accorcia").toBe(grown.stage);
      expect(shorter.puts).toBe(grown.puts);
      expect(shorter.revision).toBe(grown.revision);
      expectSamePlaces(shorter, before, "schermo più basso");
      expect(shorter.stageRect.bottom).toBeLessThanOrEqual(700 + 1);
      await useDevice(send, tablet(TABLET));
      await until(send, `window.innerHeight === ${TABLET.height}`);
      await pause(1800);
      const back = await snap(send);
      expect(back.stage).toBe(grown.stage);
      expect(back.puts).toBe(grown.puts);
      expect(back.revision).toBe(grown.revision);

      // «Fatto»: uscire dalla modifica non cambia né posizioni né tela, e non salva niente di più.
      await evaluate(send, `window.__save()`);
      await until(send, `document.documentElement.dataset.edit === ""`);
      await pause(400);
      const saved = await snap(send);
      expect(saved.stage).toBe(grown.stage);
      expect(saved.puts).toBe(grown.puts);
      expectSamePlaces(saved, before, "dopo «Fatto»");
      expect(saved.overlaps).toEqual([]);

      // ---- D. Riaprendo la dashboard sul tablet la tela è già alta come lo schermo e le card stanno ferme. ----
      await open(session, "keep=1");
      await settled(send);
      const reopened = await snap(send);
      expect(reopened.stage).toBe(`${SEED.width}x${GROWN_HEIGHT}`);
      expect(reopened.revision).toBe(0);
      expect(reopened.puts).toBe(saved.puts);
      expect(TABLET.height - reopened.stageRect.bottom, "nessun vuoto").toBeLessThanOrEqual(4);
      expectSamePlaces(reopened, before, "tablet riaperto");
      expect(reopened.keys).toEqual(saved.keys);
      expect(reopened.overlaps).toEqual([]);
      await pause(4600);
      const reopenedLater = await snap(send);
      expect(reopenedLater.puts, "guardare non salva niente").toBe(saved.puts);
      expect(reopenedLater.stage).toBe(reopened.stage);

      // ---- E. Un altro schermo (computer grande, mai aperto prima) vede le card nello stesso punto della tela. ----
      await useDevice(send, desktop({ width: 1920, height: 1080 }));
      await open(session, "other=1");
      await settled(send);
      const other = await snap(send);
      expect(other.stage).toBe(`${SEED.width}x${GROWN_HEIGHT}`);
      expect(other.keys).toEqual(saved.server?.entries);
      expectSamePlaces(other, before, "altro schermo");
      expect(other.overlaps).toEqual([]);
      expect(other.puts, "un nuovo schermo non salva").toBe(saved.puts);
      // La tela sta tutta nello schermo, centrata, senza uscire.
      expect(other.stageRect.bottom).toBeLessThanOrEqual(1080 + 1);
      // Anche in modifica un computer non cambia la tela.
      await evaluate(send, `window.__setEdit(true)`);
      await pause(3600);
      const otherEdit = await snap(send);
      expect(otherEdit.stage).toBe(other.stage);
      expect(otherEdit.puts).toBe(saved.puts);
      expectSamePlaces(otherEdit, before, "altro schermo in modifica");
      await evaluate(send, `window.__save()`);

      expect(session.errors, "errori nella pagina").toEqual([]);
    });
  }, 180_000);

  it("con più card di quante ne stiano, l'allungamento libera posto: le card già messe restano ferme e quelle fuori trovano un posto", async () => {
    await withChrome(async (session) => {
      const { send } = session;
      const desktopUa = await evaluate<string>(send, "navigator.userAgent");
      const desktop: Device = { ...SEED, userAgent: desktopUa, touch: false };
      const tablet: Device = { ...TABLET, userAgent: COMPANION_UA, touch: true };

      // Lo schermo che crea la disposizione: le scritte larghe e la cassa non ci stanno e restano fuori.
      await useDevice(send, desktop);
      await open(session, "fresh=1&set=full");
      await settled(send);
      await until(send, `localStorage.getItem("__server") !== null`, 20_000);
      const seeded = await snap(send);
      expect(seeded.stage).toBe(`${SEED.width}x${SEED.height}`);
      expect(seeded.withheld.length, "qualche card non ci sta").toBeGreaterThan(0);
      expect(seeded.overlaps).toEqual([]);
      expect(Object.keys(seeded.server?.entries ?? {}).length).toBe(seeded.tiles.length);

      // Il tablet apre la stessa disposizione: lo stesso vuoto sotto, le stesse card fuori.
      await useDevice(send, tablet);
      await open(session, "keep=1&set=full");
      await settled(send);
      const before = await snap(send);
      expect(before.stage).toBe(`${SEED.width}x${SEED.height}`);
      expect(before.withheld).toEqual(seeded.withheld);
      expectSamePlaces(before, seeded, "tablet, solo guardare");
      expect(before.puts).toBe(seeded.puts);

      // Entrando in modifica la tela si allunga e le card che non c'erano trovano posto.
      await evaluate(send, `window.__setEdit(true)`);
      await until(
        send,
        `document.documentElement.dataset.stage === "${SEED.width}x${GROWN_HEIGHT}" && document.documentElement.dataset.settled === "1"`,
        20_000
      );
      // Le nuove card si vedono quando il ridisegno è finito: aspetto che non ne manchi nessuna delle trovate.
      await pause(800);
      const grown = await snap(send);
      expect(grown.stage).toBe(`${SEED.width}x${GROWN_HEIGHT}`);
      expect(grown.withheld.length, "dopo l'allungamento ne mancano meno").toBeLessThan(before.withheld.length);
      expect(grown.tiles.length).toBeGreaterThan(before.tiles.length);
      expect(grown.overlaps).toEqual([]);
      expectInsideStage(grown, "dopo l'allungamento");
      // Quelle che si vedevano prima stanno dove stavano.
      expectSamePlaces({ ...grown, tiles: grown.tiles.filter((tile) => before.tiles.some((old) => old.id === tile.id)) }, before, "card già messe");
      // La riga sotto l'intestazione è la stessa su ogni schermo, scalato o no.
      expect(before.master?.landscapeTop, "riga sul tablet").toBe(seeded.master?.landscapeTop);
      expect(grown.master?.landscapeTop, "riga dopo l'allungamento").toBe(seeded.master?.landscapeTop);
      // Il vuoto sotto la tela non c'è più.
      expect(TABLET.height - grown.stageRect.bottom).toBeLessThanOrEqual(4);

      // Anche le nuove card finiscono sul server, e da lì agli altri schermi.
      const count = grown.tiles.length;
      await until(
        send,
        `(() => {
          const server = JSON.parse(localStorage.getItem("__server"));
          const keys = Object.keys(localStorage).filter((name) => name.startsWith("dashboard.floating") && name.includes("grow1") && !name.startsWith("dashboard.floatingLayout."));
          return keys.length === ${count} && server.height === ${GROWN_HEIGHT} && keys.every((name) => server.entries[name] === localStorage.getItem(name));
        })()`,
        15_000
      );
      await evaluate(send, `window.__save()`);
      await until(send, `document.documentElement.dataset.edit === ""`);
      await pause(3600);
      const saved = await snap(send);
      expect(saved.stage).toBe(grown.stage);
      expect(saved.server?.entries).toEqual(saved.keys);
      expectSamePlaces(saved, grown, "dopo «Fatto»");
      expect(saved.puts, "un salvataggio per la tela e uno per le card nuove").toBeLessThanOrEqual(before.puts + 3);

      await useDevice(send, { ...desktop, width: 1920, height: 1080 });
      await open(session, "other=1&set=full");
      await settled(send);
      const other = await snap(send);
      expect(other.stage).toBe(grown.stage);
      expect(other.withheld).toEqual(saved.withheld);
      expect(other.overlaps).toEqual([]);
      expectSamePlaces(other, saved, "altro schermo");
      expect(other.puts).toBe(saved.puts);

      expect(session.errors, "errori nella pagina").toEqual([]);
    });
  }, 180_000);

  it("le card automatiche subito sotto l'intestazione restano dove sono quando la tela si allunga", async () => {
    await withChrome(async (session) => {
      const { send } = session;
      const desktopUa = await evaluate<string>(send, "navigator.userAgent");

      await useDevice(send, { ...SEED, userAgent: desktopUa, touch: false });
      await open(session, "fresh=1&set=top");
      await settled(send);
      await until(send, `localStorage.getItem("__server") !== null`, 20_000);
      const seeded = await snap(send);
      expect(seeded.withheld).toEqual([]);
      // I sensori sono automatici e stanno nella prima fila, a pochi pixel dalla riga sotto l'intestazione.
      const firstRow = seeded.tiles.filter((tile) => tile.id.startsWith("sensor"));
      expect(firstRow).toHaveLength(3);
      for (const tile of firstRow) expect(tile.top, `${tile.id} in alto`).toBeLessThan(HEADING_BOTTOM + 40);
      expect(Object.keys(seeded.master?.auto ?? {}).length, "ci sono card automatiche").toBeGreaterThanOrEqual(3);

      await useDevice(send, { ...TABLET, userAgent: COMPANION_UA, touch: true });
      await open(session, "keep=1&set=top");
      await settled(send);
      const before = await snap(send);
      expectSamePlaces(before, seeded, "tablet, solo guardare");

      await evaluate(send, `window.__clearWrites()`);
      await evaluate(send, `window.__setEdit(true)`);
      await until(
        send,
        `document.documentElement.dataset.stage === "${SEED.width}x${GROWN_HEIGHT}" && document.documentElement.dataset.settled === "1"`,
        20_000
      );
      await pause(1200);
      const grown = await snap(send);
      const writes = await evaluate<Array<{ op: string; key: string; value: string | null }>>(send, "window.__writes()");
      expect(grown.stage).toBe(`${SEED.width}x${GROWN_HEIGHT}`);
      expectSamePlaces(grown, before, "card automatiche in alto");
      for (const tile of grown.tiles) {
        expect(grown.mounts[tile.id] - before.mounts[tile.id], `${tile.id}: ridisegnata una volta`).toBe(1);
      }
      expect(writes.filter((write) => write.op === "remove")).toEqual([]);
      for (const key of Object.keys(before.keys)) {
        const mine = writes.filter((write) => write.op === "set" && write.key === key);
        expect(mine.map((write) => write.value), `scritture di ${key}`).toEqual([grown.keys[key]]);
      }
      expect(grown.master?.landscapeTop).toBe(seeded.master?.landscapeTop);
      expect(grown.overlaps).toEqual([]);
      expect(session.errors, "errori nella pagina").toEqual([]);
    });
  }, 120_000);
});
