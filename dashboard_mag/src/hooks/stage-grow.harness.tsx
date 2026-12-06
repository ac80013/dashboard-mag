/**
 * Pagina di prova per `stage-grow.dom.test.ts`, che la apre in un Chrome vero.
 *
 * Usa i veri `useSharedLayout` e `useFloatingOrientation`, la tela come quella dell'app (ancorata in alto, scalata,
 * con le card ancorate al bordo basso) e un server finto che ricorda la disposizione tra una pagina e l'altra.
 * Le card sono rettangoli che leggono la posizione dal browser come quelle vere.
 */
import { useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useFloatingOrientation } from "@/hooks/use-floating-orientation";
import { useSharedLayout } from "@/hooks/use-shared-layout";
import { floatingStorageKey, layoutStorageKey, type FloatingWidgetInput } from "@/lib/floating-orientation-layout";
import { fitStage, type Viewport } from "@/lib/screen-stage";
import { setStageRuntime } from "@/lib/stage-runtime";

const DASH = "grow1";
const SERVER_KEY = "__server";
const PUTS_KEY = "__puts";

type Record = { updatedAt: string; width: number; height: number; entries: { [key: string]: string } };

function readServer(): Record | null {
  try {
    const raw = localStorage.getItem(SERVER_KEY);
    return raw ? (JSON.parse(raw) as Record) : null;
  } catch {
    return null;
  }
}

// Server finto: GET e PUT di /api/device-layouts, tenuto nel browser per sopravvivere ai ricaricamenti.
let counter = Number(localStorage.getItem("__counter") ?? "0");
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (!url.includes("/api/device-layouts")) return new Response("{}", { status: 404 });
  if (init?.method === "PUT") {
    const body = JSON.parse(String(init.body)) as { width: number; height: number; entries: { [key: string]: string } };
    counter += 1;
    localStorage.setItem("__counter", String(counter));
    const record: Record = { updatedAt: `rev-${counter}`, width: body.width, height: body.height, entries: body.entries };
    localStorage.setItem(SERVER_KEY, JSON.stringify(record));
    localStorage.setItem(PUTS_KEY, String(Number(localStorage.getItem(PUTS_KEY) ?? "0") + 1));
    return new Response(JSON.stringify({ updatedAt: record.updatedAt }), { status: 200 });
  }
  const record = readServer();
  if (!record) return new Response("{}", { status: 404 });
  return new Response(JSON.stringify({ device: record }), { status: 200 });
}) as typeof fetch;

// Registro delle scritture sulle posizioni: chi le riscrive due volte, o fuori posto, si vede da qui.
type Write = { op: "set" | "remove"; key: string; value: string | null };
const writeLog: Write[] = [];
const storageProto = Storage.prototype;
const rawSet = storageProto.setItem;
const rawRemove = storageProto.removeItem;
storageProto.setItem = function (key: string, value: string) {
  if (key.startsWith("dashboard.floating")) writeLog.push({ op: "set", key, value });
  return rawSet.call(this, key, value);
};
storageProto.removeItem = function (key: string) {
  if (key.startsWith("dashboard.floating")) writeLog.push({ op: "remove", key, value: null });
  return rawRemove.call(this, key);
};
(window as unknown as { __writes: () => Write[]; __clearWrites: () => void }).__writes = () => writeLog.slice();
(window as unknown as { __clearWrites: () => void }).__clearWrites = () => {
  writeLog.length = 0;
};

const params = new URLSearchParams(window.location.search);
if (!params.has("keep")) {
  const server = localStorage.getItem(SERVER_KEY);
  const puts = localStorage.getItem(PUTS_KEY);
  const count = localStorage.getItem("__counter");
  localStorage.clear();
  // Un altro dispositivo: ha il suo browser vuoto ma il server è lo stesso.
  if (params.has("other")) {
    if (server) localStorage.setItem(SERVER_KEY, server);
    if (puts) localStorage.setItem(PUTS_KEY, puts);
    if (count) localStorage.setItem("__counter", count);
    counter = Number(count ?? "0");
  } else {
    counter = 0;
  }
}

/** Quelle che stanno nella tela di partenza: sei luci e tre sensori. */
const FIT: FloatingWidgetInput[] = [
  ...Array.from({ length: 6 }, (_, index) => ({
    id: `lamp${index + 1}`,
    type: "light_card",
    page: 0,
    card_layout: "horizontal" as const,
    width: 240,
    height: 70,
  })),
  ...Array.from({ length: 3 }, (_, index) => ({
    id: `sensor${index + 1}`,
    type: "sensor_card",
    page: 0,
    width: 260,
    height: 108,
  })),
];

/**
 * Troppe per la tela bassa: le due scritte larghe non trovano posto finché la tela non si allunga, e la cassa
 * (alta 340) non ne trova nemmeno dopo.
 */
const FULL: FloatingWidgetInput[] = [
  ...FIT,
  { id: "wide", type: "text_card", page: 0, width: 640, height: 72 },
  { id: "note", type: "text_card", page: 0, width: 400, height: 72 },
  { id: "speaker", type: "media_card", page: 0, width: 280, height: 340 },
];

/** Le stesse card, ma con i sensori per primi: le card automatiche finiscono subito sotto l'intestazione. */
const TOP: FloatingWidgetInput[] = [...FIT.filter((widget) => widget.type === "sensor_card"), ...FIT.filter((widget) => widget.type !== "sensor_card")];

const WIDGETS: FloatingWidgetInput[] = params.get("set") === "full" ? FULL : params.get("set") === "top" ? TOP : FIT;

function keyFor(widget: FloatingWidgetInput): string {
  return floatingStorageKey(widget.type, DASH, widget.id) ?? "";
}

const mounts: { [id: string]: number } = {};

function FakeCard({ widget }: { widget: FloatingWidgetInput }) {
  const key = keyFor(widget);
  // Quante volte la card nasce: un ridisegno in più si vedrebbe come uno sfarfallio sul tablet.
  useEffect(() => {
    mounts[widget.id] = (mounts[widget.id] ?? 0) + 1;
  }, [widget.id]);
  // Come le card vere: la posizione si legge una volta, quando la card nasce.
  const [raw] = useState(() => localStorage.getItem(key));
  if (!raw) return null;
  const parsed = JSON.parse(raw) as { left: number; bottom: number };
  return (
    <div
      data-tile={widget.id}
      style={{
        position: "absolute",
        left: parsed.left,
        bottom: parsed.bottom,
        width: widget.width,
        height: widget.height,
        background: "#4b5563",
        border: "1px solid #fff",
        boxSizing: "border-box",
      }}
    />
  );
}

function App() {
  const [editMode, setEditMode] = useState(false);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  useLayoutEffect(() => {
    const read = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  const shared = useSharedLayout({ dashboardId: DASH, editMode, viewport });
  const layout = useFloatingOrientation({
    dashboardId: DASH,
    ready: shared.ready,
    widgets: WIDGETS,
    editMode,
    expectsHeading: true,
    stage: shared.stage,
    syncRevision: shared.revision,
  });
  const { commitEdits } = layout;
  useEffect(() => {
    const api = window as unknown as { __setEdit: (on: boolean) => void; __save: () => void };
    api.__setEdit = setEditMode;
    // «Fatto» della pagina vera: prima si confermano le posizioni, poi si esce dalla modifica.
    api.__save = () => {
      commitEdits();
      setEditMode(false);
    };
  }, [commitEdits]);
  const geometry = viewport ? fitStage(viewport, shared.stage) : null;
  // Le card leggono misura e scala da qui, come con la tela vera.
  setStageRuntime(geometry?.active ? geometry : null);

  const withheld = new Set(layout.withheldIds);
  const placed = WIDGETS.filter((widget) => !withheld.has(widget.id));

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.stage = shared.stage ? `${shared.stage.w}x${shared.stage.h}` : "";
    root.dataset.revision = String(shared.revision);
    root.dataset.ready = shared.ready ? "1" : "";
    root.dataset.edit = editMode ? "1" : "";
    root.dataset.scale = geometry?.active ? String(geometry.scale) : "";
    root.dataset.withheld = String(withheld.size);
    const placedWidgets = WIDGETS.filter((widget) => !withheld.has(widget.id));
    root.dataset.withheldIds = [...withheld].sort().join(",");
    const allKeys = placedWidgets.every((widget) => localStorage.getItem(keyFor(widget)) != null);
    const drawn = document.querySelectorAll("[data-tile]").length === placedWidgets.length;
    root.dataset.settled = shared.ready && geometry?.active && placedWidgets.length > 0 && allKeys && drawn ? "1" : "";
  });

  if (!geometry?.active) return null;
  return (
    <div
      data-screen-stage
      style={{
        position: "absolute",
        left: geometry.left,
        top: geometry.top,
        width: geometry.width,
        height: geometry.height,
        transform: `scale(${geometry.scale})`,
        transformOrigin: "0 0",
        background: "#111827",
        outline: "1px solid #6366f1",
      }}
    >
      <div data-app-header style={{ position: "absolute", left: 0, top: 0, width: geometry.width, height: 64 }} />
      <div data-app-page-heading style={{ position: "absolute", left: 0, top: 64, width: geometry.width, height: 128 }} />
      {shared.ready ? (
        // Come la pagina vera: le card nascono solo quando si sa cosa c'è sul server, e si rifanno da zero
        // quando cambiano le posizioni (nuova disposizione dal server, o tela che si allunga).
        <div key={`${layout.epoch}-${shared.revision}`} style={{ position: "absolute", inset: 0 }}>
          {placed.map((widget) => (
            <FakeCard key={widget.id} widget={widget} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Come un trascinamento vero: la card salva la nuova posizione e si sposta lei stessa. Il resto lo fa l'app:
 * chi trascina non ridisegna le altre card.
 */
(window as unknown as { __drag: (id: string, left: number, bottom: number) => boolean }).__drag = (id, left, bottom) => {
  const widget = WIDGETS.find((candidate) => candidate.id === id);
  if (!widget) return false;
  localStorage.setItem(keyFor(widget), JSON.stringify({ left, bottom }));
  const node = document.querySelector<HTMLElement>(`[data-tile="${id}"]`);
  if (node) {
    node.style.left = `${left}px`;
    node.style.bottom = `${bottom}px`;
  }
  return true;
};

type Snapshot = {
  stage: string;
  revision: number;
  scale: number;
  viewport: [number, number];
  stageRect: { top: number; bottom: number; height: number };
  tiles: { id: string; left: number; top: number; w: number; h: number }[];
  keys: { [key: string]: string };
  master: unknown;
  server: Record | null;
  puts: number;
  overlaps: string[];
  withheld: string[];
  mounts: { [id: string]: number };
};

(window as unknown as { __snapshot: () => Snapshot }).__snapshot = () => {
  const root = document.documentElement;
  const scale = Number(root.dataset.scale || "1");
  const stageNode = document.querySelector("[data-screen-stage]");
  const stageBox = stageNode ? stageNode.getBoundingClientRect() : { top: 0, bottom: 0, height: 0, left: 0 };
  const tiles = [...document.querySelectorAll("[data-tile]")].map((node) => {
    const rect = node.getBoundingClientRect();
    return {
      id: node.getAttribute("data-tile") ?? "",
      left: (rect.left - stageBox.left) / scale,
      top: (rect.top - stageBox.top) / scale,
      w: rect.width / scale,
      h: rect.height / scale,
    };
  });
  const overlaps: string[] = [];
  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      const a = tiles[i];
      const b = tiles[j];
      const ox = Math.min(a.left + a.w, b.left + b.w) - Math.max(a.left, b.left);
      const oy = Math.min(a.top + a.h, b.top + b.h) - Math.max(a.top, b.top);
      if (ox > 0.5 && oy > 0.5) overlaps.push(`${a.id}x${b.id}`);
    }
  }
  const keys: { [key: string]: string } = {};
  for (const widget of WIDGETS) {
    const key = keyFor(widget);
    const raw = localStorage.getItem(key);
    if (raw != null) keys[key] = raw;
  }
  let master: unknown = null;
  try {
    master = JSON.parse(localStorage.getItem(layoutStorageKey(DASH)) ?? "null");
  } catch {
    master = null;
  }
  return {
    stage: root.dataset.stage ?? "",
    revision: Number(root.dataset.revision ?? "0"),
    scale,
    viewport: [window.innerWidth, window.innerHeight],
    stageRect: { top: stageBox.top, bottom: stageBox.bottom, height: stageBox.height },
    tiles: tiles.sort((a, b) => a.id.localeCompare(b.id)),
    keys,
    master,
    server: readServer(),
    puts: Number(localStorage.getItem(PUTS_KEY) ?? "0"),
    overlaps,
    withheld: (root.dataset.withheldIds ?? "").split(",").filter(Boolean),
    mounts: { ...mounts },
  };
};

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
