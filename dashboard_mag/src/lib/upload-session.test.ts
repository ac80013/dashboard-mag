import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codeMatches, signUploadSession, UPLOAD_COOKIE, uploadAuthorized, uploadEnabled } from "./upload-session";
import { SESSION_COOKIE, signSession } from "./session";

const OLD = { ...process.env };

function req(cookie: string): Request {
  return new Request("http://x/api/screensaver/photos", { headers: { cookie } });
}

describe("upload-session", () => {
  beforeEach(() => {
    process.env.APP_SECRET = "s".repeat(40);
    process.env.UPLOAD_CODE = "casa1234";
  });
  afterEach(() => {
    process.env = { ...OLD };
  });

  it("è attivo solo con un codice abbastanza lungo", () => {
    expect(uploadEnabled()).toBe(true);
    process.env.UPLOAD_CODE = "ab";
    expect(uploadEnabled()).toBe(false);
    process.env.UPLOAD_CODE = "";
    expect(uploadEnabled()).toBe(false);
  });

  it("accetta solo il codice giusto", () => {
    expect(codeMatches("casa1234")).toBe(true);
    expect(codeMatches(" casa1234 ")).toBe(true);
    expect(codeMatches("sbagliato")).toBe(false);
  });

  it("il cookie di caricamento autorizza", () => {
    expect(uploadAuthorized(req(`${UPLOAD_COOKIE}=${signUploadSession()}`))).toBe(true);
  });

  it("il cookie della dashboard NON vale come caricamento e viceversa", () => {
    expect(uploadAuthorized(req(`${SESSION_COOKIE}=${signSession(process.env.APP_SECRET!)}`))).toBe(false);
    expect(uploadAuthorized(req(`${UPLOAD_COOKIE}=${signSession(process.env.APP_SECRET!)}`))).toBe(false);
  });

  it("cambiando il codice il cookie vecchio smette di valere", () => {
    const cookie = `${UPLOAD_COOKIE}=${signUploadSession()}`;
    process.env.UPLOAD_CODE = "altro5678";
    expect(uploadAuthorized(req(cookie))).toBe(false);
  });

  it("senza codice impostato nessun cookie vale", () => {
    const cookie = `${UPLOAD_COOKIE}=${signUploadSession()}`;
    process.env.UPLOAD_CODE = "";
    expect(uploadAuthorized(req(cookie))).toBe(false);
  });
});
