import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codeEnabled, codeMatches, signUploadSession, tokenValid, UPLOAD_COOKIE, uploadAuthorized, uploadEnabled } from "./upload-session";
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

  it("il QR funziona anche senza codice; il codice è facoltativo", () => {
    process.env.UPLOAD_CODE = "";
    expect(uploadEnabled()).toBe(true);
    expect(codeEnabled()).toBe(false);
    expect(codeMatches("")).toBe(false);
    expect(tokenValid(signUploadSession())).toBe(true);
    process.env.APP_SECRET = "";
    expect(uploadEnabled()).toBe(false);
  });

  it("il gettone del QR non vale se firmato con la chiave della dashboard", () => {
    expect(tokenValid(signSession(process.env.APP_SECRET!))).toBe(false);
    expect(tokenValid("rotto")).toBe(false);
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

  it("senza APP_SECRET nessun cookie vale", () => {
    const cookie = `${UPLOAD_COOKIE}=${signUploadSession()}`;
    process.env.APP_SECRET = "";
    expect(uploadAuthorized(req(cookie))).toBe(false);
  });
});
