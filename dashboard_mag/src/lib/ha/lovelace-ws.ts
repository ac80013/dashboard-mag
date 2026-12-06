/**
 * Una connessione WebSocket a Home Assistant per gestire le Plance (Lovelace).
 * Solo lato server. Accetta soltanto i comandi elencati qui sotto, uno dopo l'altro.
 * Il token viaggia sul socket e non finisce mai in un messaggio d'errore.
 */

import { haWebSocketUrl } from "./websocket";
import type { HaWsConfig } from "./ws-commands";

export const LOVELACE_WS_ALLOWLIST = [
  "lovelace/resources",
  "lovelace/resources/create",
  "lovelace/resources/update",
  "lovelace/dashboards/list",
  "lovelace/dashboards/create",
  "lovelace/dashboards/update",
  "lovelace/dashboards/delete",
  "lovelace/config/save",
] as const;

const ALLOWED: ReadonlySet<string> = new Set(LOVELACE_WS_ALLOWLIST);

export const LOVELACE_WS_TIMEOUT_MS = 20_000;

export type LovelaceCommand = { type: (typeof LOVELACE_WS_ALLOWLIST)[number] } & Record<string, unknown>;

export class HaCommandError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "HaCommandError";
    this.code = code;
  }
}

export type LovelaceSend = (command: LovelaceCommand) => Promise<unknown>;

type Frame = {
  type?: string;
  id?: number;
  success?: boolean;
  result?: unknown;
  message?: string;
  error?: { code?: string; message?: string };
};

export async function withLovelaceSocket<T>(
  config: HaWsConfig,
  run: (send: LovelaceSend) => Promise<T>,
  timeoutMs = LOVELACE_WS_TIMEOUT_MS
): Promise<T> {
  const WebSocketImpl = (await import("ws")).default;
  const ws = new WebSocketImpl(haWebSocketUrl(config.baseUrl));
  const clean = (message: string) => (message.includes(config.token) ? "Errore" : message);

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let nextId = 1;
    const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();

    const finish = (error: Error | null, value?: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const entry of pending.values()) entry.reject(error ?? new Error("Connessione chiusa"));
      pending.clear();
      try {
        ws.close();
      } catch {
        // già in chiusura
      }
      if (error) reject(error);
      else resolve(value as T);
    };

    const timer = setTimeout(() => finish(new Error("Home Assistant non risponde (timeout).")), timeoutMs);

    const send: LovelaceSend = (command) => {
      if (!ALLOWED.has(command.type)) {
        return Promise.reject(new Error(`Comando non consentito: ${String(command.type)}`));
      }
      const id = nextId++;
      return new Promise<unknown>((res, rej) => {
        pending.set(id, { resolve: res, reject: rej });
        ws.send(JSON.stringify({ ...command, id }));
      });
    };

    ws.on("error", (err: Error) => finish(new Error(clean(err.message || "Connessione a Home Assistant non riuscita"))));
    ws.on("close", () => finish(new Error("Connessione a Home Assistant chiusa")));

    ws.on("message", (raw: Buffer | string) => {
      let frame: Frame;
      try {
        frame = JSON.parse(raw.toString()) as Frame;
      } catch {
        return;
      }
      if (frame.type === "auth_required") {
        ws.send(JSON.stringify({ type: "auth", access_token: config.token }));
        return;
      }
      if (frame.type === "auth_invalid") {
        finish(new Error(clean(frame.message ?? "Autenticazione non riuscita")));
        return;
      }
      if (frame.type === "auth_ok") {
        run(send).then(
          (value) => finish(null, value),
          (error: unknown) => finish(error instanceof Error ? error : new Error(String(error)))
        );
        return;
      }
      if (frame.type === "result" && typeof frame.id === "number") {
        const entry = pending.get(frame.id);
        if (!entry) return;
        pending.delete(frame.id);
        if (frame.success) {
          entry.resolve(frame.result);
        } else {
          const code = typeof frame.error?.code === "string" ? frame.error.code : "error";
          const message = typeof frame.error?.message === "string" ? clean(frame.error.message) : "Comando non riuscito";
          entry.reject(new HaCommandError(code, message));
        }
      }
    });
  });
}
