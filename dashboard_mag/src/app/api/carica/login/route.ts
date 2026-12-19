import { NextResponse } from "next/server";
import { clientRateLimitKey } from "@/lib/client-address";
import { clearLoginFailures, loginAllowed, recordLoginFailure } from "@/lib/login-rate-limit";
import {
  codeMatches,
  signUploadSession,
  tokenValid,
  UPLOAD_COOKIE,
  UPLOAD_MAX_AGE_SEC,
  uploadEnabled,
} from "@/lib/upload-session";

export const dynamic = "force-dynamic";

function secureCookie(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

/** Collegamento del telefono: gettone del QR (o codice facoltativo). Dà un cookie valido solo per /carica e le foto del salvaschermo. */
export async function POST(request: Request) {
  if (!uploadEnabled()) {
    return NextResponse.json({ error: "Caricamento non attivo" }, { status: 404 });
  }
  const key = `upload:${clientRateLimitKey(request.headers)}`;
  const limited = loginAllowed(key);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Troppi tentativi" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }
  let body: { code?: string; token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  const token = typeof body.token === "string" ? body.token : "";
  if (!(token && tokenValid(token)) && !(code && codeMatches(code))) {
    recordLoginFailure(key);
    return NextResponse.json({ error: "Non valido" }, { status: 401 });
  }
  clearLoginFailures(key);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(UPLOAD_COOKIE, signUploadSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: UPLOAD_MAX_AGE_SEC,
  });
  return response;
}
