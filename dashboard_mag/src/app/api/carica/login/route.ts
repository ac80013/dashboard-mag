import { NextResponse } from "next/server";
import { clientRateLimitKey } from "@/lib/client-address";
import { clearLoginFailures, loginAllowed, recordLoginFailure } from "@/lib/login-rate-limit";
import { codeMatches, signUploadSession, UPLOAD_COOKIE, uploadEnabled } from "@/lib/upload-session";
import { SESSION_MAX_AGE_SEC } from "@/lib/session";

export const dynamic = "force-dynamic";

function secureCookie(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

/** Codice di caricamento dal telefono: dà un cookie che vale solo per la pagina /carica e le foto del salvaschermo. */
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
  let body: { code?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  if (!codeMatches(code)) {
    recordLoginFailure(key);
    return NextResponse.json({ error: "Codice sbagliato" }, { status: 401 });
  }
  clearLoginFailures(key);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(UPLOAD_COOKIE, signUploadSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: Math.min(SESSION_MAX_AGE_SEC, 60 * 60 * 24 * 30),
  });
  return response;
}
