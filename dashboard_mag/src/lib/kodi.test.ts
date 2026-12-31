import { describe, expect, it } from "vitest";
import { findKodi, kodiDeviceKind } from "./kodi";
import type { HassLike } from "./voice-ha";
import { effectiveWakeWord } from "./wake-word";

const hass = (reply: () => unknown) => ({ callWS: async () => reply() }) as unknown as HassLike;

describe("collegamento con KODI", () => {
  it("lo trova dove c'è", async () => {
    const info = { versione: "2.0.0", programma: "/api/kodi_voice/app/kodi.js?authSig=x", master: true, pipeline: "p1", admin: true };
    expect(await findKodi(hass(() => info))).toEqual(info);
  });

  it("dove non c'è (o è una versione vecchia) risponde null, mentre si avvia si riprova", async () => {
    const fail = (code: string) => () => {
      throw { code };
    };
    expect(await findKodi(hass(fail("unknown_command")))).toBeNull();
    expect(await findKodi(hass(() => ({})))).toBeNull();
    await expect(findKodi(hass(fail("not_ready")))).rejects.toEqual({ code: "not_ready" });
  });

  it("riconosce tablet, telefono e PC", () => {
    const kind = (userAgent: string, maxTouchPoints: number, width: number, height: number) => kodiDeviceKind({ userAgent, maxTouchPoints }, { width, height });
    expect(kind("Mozilla/5.0 (Linux; Android 14; A6 Build/UP1A; wv) Version/4.0 Chrome/159 Safari/537.36 Home Assistant/2026.12", 5, 1280, 800)).toBe("tablet");
    expect(kind("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/159 Mobile Safari/537.36", 5, 412, 915)).toBe("telefono");
    expect(kind("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", 5, 390, 844)).toBe("telefono");
    expect(kind("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26 Safari/605", 5, 820, 1180)).toBe("tablet");
    expect(kind("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159 Safari/537.36", 10, 1360, 768)).toBe("pc");
  });
});

describe("parola di attivazione", () => {
  it("«Ehi Kodi» vale solo dove c'è KODI, altrimenti Okay Nabu", () => {
    expect(effectiveWakeWord("home_assistant", "present")).toBe("home_assistant");
    expect(effectiveWakeWord("home_assistant", "absent")).toBe("ok_nabu");
    expect(effectiveWakeWord("home_assistant", "unknown")).toBeNull();
    expect(effectiveWakeWord("hey_jarvis", "present")).toBe("hey_jarvis");
  });
});
