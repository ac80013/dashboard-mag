/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/screen-diag/route";
import { collectScreenDiag, reportScreenDiag } from "./screen-diag";

vi.mock("@/lib/require-api-auth", () => ({
  requireApiAuth: vi.fn(async (request?: Request) =>
    request?.headers.get("x-test-denied") ? new Response(null, { status: 401 }) : null
  ),
}));

function embeddedWindow(fetchImpl: (...args: unknown[]) => Promise<unknown>) {
  const frame = document.createElement("iframe");
  document.createElement("div").appendChild(frame);
  const win = {
    frameElement: frame,
    document,
    navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) Home Assistant/2026.12.0" },
    innerWidth: 1280,
    innerHeight: 800,
    outerWidth: 1280,
    outerHeight: 800,
    screen: { width: 1280, height: 800, availWidth: 1280, availHeight: 800 },
    devicePixelRatio: 1.75,
    visualViewport: { width: 1280, height: 800, scale: 1, offsetLeft: 0, offsetTop: 0 },
    fetch: fetchImpl,
  } as unknown as Window;
  return { win, frame };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("misure per il registro", () => {
  it("raccoglie solo numeri e poche etichette", () => {
    const { win } = embeddedWindow(async () => ({}));
    const data = collectScreenDiag("fullscreen-on", win);
    expect(data.reason).toBe("fullscreen-on");
    expect(data.win).toEqual([1280, 800]);
    expect(data.screen).toEqual([1280, 800]);
    expect(data.dpr).toBe(1.75);
    expect(data.vv).toEqual([1280, 800, 1, 0, 0]);
    expect(typeof data.ua).toBe("string");
    expect(JSON.stringify(data).length).toBeLessThan(1500);
  });

  it("le misure mancanti diventano -1, mai un errore", () => {
    const { win } = embeddedWindow(async () => ({}));
    (win as unknown as { screen: unknown }).screen = undefined;
    (win as unknown as { visualViewport: unknown }).visualViewport = null;
    const data = collectScreenDiag("start", win);
    expect(data.screen).toEqual([-1, -1]);
    expect(data.vv).toBeNull();
  });

  it("le manda all'add-on solo da dentro un riquadro", () => {
    const fetchSpy = vi.fn(async () => ({}));
    const inside = embeddedWindow(fetchSpy);
    reportScreenDiag("start", inside.win);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/screen-diag");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body)).reason).toBe("start");

    const outside = embeddedWindow(fetchSpy);
    (outside.win as unknown as { frameElement: unknown }).frameElement = null;
    reportScreenDiag("start", outside.win);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("se la rete non c'è non dà errori", () => {
    const { win } = embeddedWindow(() => Promise.reject(new Error("offline")));
    expect(() => reportScreenDiag("start", win)).not.toThrow();
    const broken = embeddedWindow(() => {
      throw new Error("sync");
    });
    expect(() => reportScreenDiag("start", broken.win)).not.toThrow();
  });
});

describe("rotta che le scrive nel registro", () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    POST(new Request("http://x/api/screen-diag", { method: "POST", body, headers }));

  it("scrive una riga sola e risponde ok", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const res = await post(JSON.stringify({ reason: "start", note: "a\nb" }));
    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalledTimes(1);
    const [tag, line] = log.mock.calls[0] as [string, string];
    expect(tag).toBe("[screen-diag]");
    // L'a-capo arrivato da fuori resta dentro la stringa (escape), non spezza la riga del registro
    expect(line.includes("\n")).toBe(false);
  });

  it("rifiuta senza sessione, troppo grande, non JSON o non un oggetto", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect((await post("{}", { "x-test-denied": "1" })).status).toBe(401);
    expect((await post("x".repeat(5000))).status).toBe(413);
    expect((await post("non json")).status).toBe(400);
    expect((await post("[1,2]")).status).toBe(400);
    expect((await post("null")).status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });
});
