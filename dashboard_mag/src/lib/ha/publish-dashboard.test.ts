import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WebSocketServer } from "ws";
import {
  cardVersion,
  listPublished,
  publishToHa,
  readPublished,
  slugForUrlPath,
  unpublishFromHa,
  type PublishContext,
} from "./publish-dashboard";

type Sent = Record<string, unknown>;

async function startFakeHa(initial: { dashboards?: Array<{ id: string; url_path: string; title: string }>; resources?: Array<{ id: string; url: string }> } = {}) {
  const sent: Sent[] = [];
  const state = {
    dashboards: [...(initial.dashboards ?? [])],
    resources: [...(initial.resources ?? [])],
  };
  const wss = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  wss.on("connection", (socket) => {
    socket.send(JSON.stringify({ type: "auth_required" }));
    socket.on("message", (raw) => {
      const msg = JSON.parse(raw.toString()) as Sent;
      if (msg.type === "auth") {
        socket.send(JSON.stringify(msg.access_token === "good" ? { type: "auth_ok" } : { type: "auth_invalid", message: "bad token" }));
        return;
      }
      sent.push(msg);
      const reply = (result: unknown) => socket.send(JSON.stringify({ id: msg.id, type: "result", success: true, result }));
      switch (msg.type) {
        case "lovelace/resources":
          return reply(state.resources);
        case "lovelace/resources/create":
          state.resources.push({ id: `r${state.resources.length + 1}`, url: String(msg.url) });
          return reply({});
        case "lovelace/resources/update": {
          const r = state.resources.find((x) => x.id === msg.resource_id);
          if (r) r.url = String(msg.url);
          return reply({});
        }
        case "lovelace/dashboards/list":
          return reply(state.dashboards);
        case "lovelace/dashboards/create":
          state.dashboards.push({ id: `d${state.dashboards.length + 1}`, url_path: String(msg.url_path), title: String(msg.title) });
          return reply({});
        case "lovelace/dashboards/update": {
          const d = state.dashboards.find((x) => x.id === msg.dashboard_id);
          if (d) d.title = String(msg.title);
          return reply({});
        }
        case "lovelace/dashboards/delete":
          state.dashboards = state.dashboards.filter((x) => x.id !== msg.dashboard_id);
          return reply(null);
        case "lovelace/config/save":
          return reply(null);
        default:
          socket.send(JSON.stringify({ id: msg.id, type: "result", success: false, error: { code: "unknown_command", message: "nope" } }));
      }
    });
  });
  await new Promise<void>((resolve) => wss.once("listening", () => resolve()));
  const address = wss.address() as { port: number };
  return { wss, sent, state, baseUrl: `http://127.0.0.1:${address.port}` };
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "mag-pub-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function ctxFor(baseUrl: string, token = "good"): PublishContext {
  return {
    ws: { baseUrl, token },
    ingress: { slug: "local_dashboard_mag", ingressEntry: "/api/hassio_ingress/abc123" },
    version: "3.1.0",
    dir,
  };
}

describe("slugForUrlPath", () => {
  it("toglie accenti e simboli e aggiunge il trattino", () => {
    expect(slugForUrlPath("Salotto Più!")).toBe("mag-salotto-piu");
    expect(slugForUrlPath("  ")).toBe("mag-dashboard");
  });
});

describe("publishToHa", () => {
  it("registra la risorsa, crea la plancia e salva la scheda a tutto schermo", async () => {
    const ha = await startFakeHa();
    try {
      const result = await publishToHa(ctxFor(ha.baseUrl), { id: "dash1", name: "Salotto" });
      expect(result).toEqual({ urlPath: "mag-salotto", needsRestart: false });
      expect(ha.state.resources[0]?.url).toBe("/local/dashboard-mag-card.js?v=3.1.0");
      expect(ha.state.dashboards[0]).toMatchObject({ url_path: "mag-salotto", title: "Salotto" });
      const created = ha.sent.find((m) => m.type === "lovelace/dashboards/create");
      expect(created).toMatchObject({ show_in_sidebar: true, require_admin: false });
      const saved = ha.sent.find((m) => m.type === "lovelace/config/save") as { url_path: string; config: { views: Array<{ panel: boolean; cards: unknown[] }> } };
      expect(saved.url_path).toBe("mag-salotto");
      expect(saved.config.views[0]?.panel).toBe(true);
      expect(saved.config.views[0]?.cards[0]).toEqual({
        type: "custom:dashboard-mag-card",
        entry: "/api/hassio_ingress/abc123",
        slug: expect.any(String),
        path: "/dashboards/dash1",
      });
      expect(readPublished(dir)).toEqual({ dash1: "mag-salotto" });
    } finally {
      ha.wss.close();
    }
  });

  it("se è già pubblicata aggiorna invece di creare di nuovo", async () => {
    const ha = await startFakeHa();
    try {
      const ctx = ctxFor(ha.baseUrl);
      await publishToHa(ctx, { id: "dash1", name: "Salotto" });
      await publishToHa(ctx, { id: "dash1", name: "Soggiorno" });
      expect(ha.state.dashboards).toHaveLength(1);
      expect(ha.state.dashboards[0]?.title).toBe("Soggiorno");
      expect(ha.state.dashboards[0]?.url_path).toBe("mag-salotto");
      expect(ha.state.resources).toHaveLength(1);
    } finally {
      ha.wss.close();
    }
  });

  it("aggiorna la risorsa quando cambia la versione", async () => {
    const ha = await startFakeHa({ resources: [{ id: "r9", url: "/local/dashboard-mag-card.js?v=3.0.0" }] });
    try {
      await publishToHa(ctxFor(ha.baseUrl), { id: "dash1", name: "Salotto" });
      expect(ha.state.resources).toEqual([{ id: "r9", url: "/local/dashboard-mag-card.js?v=3.1.0" }]);
    } finally {
      ha.wss.close();
    }
  });

  it("non sovrascrive una plancia di altri con lo stesso indirizzo", async () => {
    const ha = await startFakeHa({ dashboards: [{ id: "x1", url_path: "mag-salotto", title: "Altro" }] });
    try {
      const result = await publishToHa(ctxFor(ha.baseUrl), { id: "dash1", name: "Salotto" });
      expect(result.urlPath).toBe("mag-salotto-2");
      expect(ha.state.dashboards.find((d) => d.id === "x1")?.title).toBe("Altro");
    } finally {
      ha.wss.close();
    }
  });

  it("segnala il riavvio quando la cartella www è stata creata adesso", async () => {
    const ha = await startFakeHa();
    try {
      writeFileSync(path.join(dir, "ha-card.json"), JSON.stringify({ state: "restart" }));
      const result = await publishToHa(ctxFor(ha.baseUrl), { id: "dash1", name: "Salotto" });
      expect(result.needsRestart).toBe(true);
    } finally {
      ha.wss.close();
    }
  });

  it("si ferma se la card non è nella cartella di Home Assistant", async () => {
    const ha = await startFakeHa();
    try {
      writeFileSync(path.join(dir, "ha-card.json"), JSON.stringify({ state: "no_mount" }));
      await expect(publishToHa(ctxFor(ha.baseUrl), { id: "dash1", name: "Salotto" })).rejects.toMatchObject({ code: "no_mount" });
      expect(ha.sent).toHaveLength(0);
    } finally {
      ha.wss.close();
    }
  });

  it("non mostra il token negli errori", async () => {
    const ha = await startFakeHa();
    try {
      await expect(publishToHa(ctxFor(ha.baseUrl, "wrong-secret"), { id: "dash1", name: "Salotto" })).rejects.toThrow(/bad token/);
    } finally {
      ha.wss.close();
    }
  });
});

describe("unpublishFromHa / listPublished", () => {
  it("rimuove la plancia e la dimentica", async () => {
    const ha = await startFakeHa();
    try {
      const ctx = ctxFor(ha.baseUrl);
      await publishToHa(ctx, { id: "dash1", name: "Salotto" });
      await publishToHa(ctx, { id: "dash2", name: "Cucina" });
      await unpublishFromHa(ctx, "dash1");
      expect(ha.state.dashboards.map((d) => d.url_path)).toEqual(["mag-cucina"]);
      expect(readPublished(dir)).toEqual({ dash2: "mag-cucina" });
    } finally {
      ha.wss.close();
    }
  });

  it("segna come non pubblicata una plancia cancellata a mano in Home Assistant", async () => {
    const ha = await startFakeHa();
    try {
      const ctx = ctxFor(ha.baseUrl);
      await publishToHa(ctx, { id: "dash1", name: "Salotto" });
      ha.state.dashboards = [];
      const { items, reachable } = await listPublished(ctx, [{ id: "dash1", name: "Salotto" }, { id: "dash2", name: "Cucina" }]);
      expect(reachable).toBe(true);
      expect(items.map((i) => i.published)).toEqual([false, false]);
    } finally {
      ha.wss.close();
    }
  });

  it("senza Home Assistant raggiungibile usa quello che ricorda", async () => {
    const ha = await startFakeHa();
    const ctx = ctxFor(ha.baseUrl);
    await publishToHa(ctx, { id: "dash1", name: "Salotto" });
    ha.wss.close();
    const { items, reachable } = await listPublished(ctx, [{ id: "dash1", name: "Salotto" }]);
    expect(reachable).toBe(false);
    expect(items[0]?.published).toBe(true);
  });
});

describe("cardVersion", () => {
  it("cambia quando cambia il contenuto della card", () => {
    const file = path.join(dir, "card.js");
    writeFileSync(file, "a");
    const first = cardVersion("3.1.2", file);
    writeFileSync(file, "b");
    const second = cardVersion("3.1.2", file);
    expect(first).toMatch(/^3\.1\.2-[0-9a-f]{8}$/);
    expect(second).not.toBe(first);
  });

  it("senza il file usa solo la versione", () => {
    expect(cardVersion("3.1.2", path.join(dir, "manca.js"))).toBe("3.1.2");
  });
});
