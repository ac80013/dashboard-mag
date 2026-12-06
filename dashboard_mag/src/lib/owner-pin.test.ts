import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  OWNER_TOKEN_HEADER,
  OWNER_TOKEN_TTL_MS,
  checkPin,
  clearPin,
  isPinSet,
  issueOwnerToken,
  ownerAllowed,
  requireOwner,
  setPin,
  validPinFormat,
  verifyOwnerToken,
} from "./owner-pin";

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "owner-pin-"));
  process.env.OWNER_PIN_DIR = dir;
});

afterEach(() => {
  delete process.env.OWNER_PIN_DIR;
  rmSync(dir, { recursive: true, force: true });
});

const req = (token?: string) => new Request("http://x/api", { headers: token ? { [OWNER_TOKEN_HEADER]: token } : {} });

describe("owner-pin", () => {
  it("senza PIN tutto è permesso", () => {
    expect(isPinSet()).toBe(false);
    expect(ownerAllowed(req())).toBe(true);
    expect(requireOwner(req())).toBeNull();
  });

  it("con PIN blocca le richieste senza token", async () => {
    setPin("4821");
    expect(isPinSet()).toBe(true);
    expect(ownerAllowed(req())).toBe(false);
    const res = requireOwner(req());
    expect(res?.status).toBe(403);
    expect(await res?.json()).toMatchObject({ code: "owner_locked" });
  });

  it("controlla il PIN e accetta il token emesso", () => {
    setPin("4821");
    expect(checkPin("4821")).toBe(true);
    expect(checkPin("1234")).toBe(false);
    const issued = issueOwnerToken();
    expect(issued).not.toBeNull();
    expect(ownerAllowed(req(issued!.token))).toBe(true);
    expect(requireOwner(req(issued!.token))).toBeNull();
  });

  it("rifiuta token scaduti, manomessi o di un altro PIN", () => {
    setPin("4821");
    const now = Date.now();
    const issued = issueOwnerToken(now)!;
    expect(verifyOwnerToken(issued.token, now + OWNER_TOKEN_TTL_MS + 1000)).toBe(false);
    const [payload] = issued.token.split(".");
    expect(verifyOwnerToken(`${payload}.firmafalsa`)).toBe(false);
    setPin("9999");
    expect(verifyOwnerToken(issued.token)).toBe(false);
  });

  it("togliere il PIN spegne la modalità cliente", () => {
    setPin("4821");
    clearPin();
    expect(isPinSet()).toBe(false);
    expect(ownerAllowed(req())).toBe(true);
  });

  it("formato del PIN", () => {
    expect(validPinFormat("1234")).toBe(true);
    expect(validPinFormat("123")).toBe(false);
    expect(validPinFormat("a".repeat(13))).toBe(false);
    expect(validPinFormat("12 34")).toBe(false);
    expect(validPinFormat(1234)).toBe(false);
  });
});
