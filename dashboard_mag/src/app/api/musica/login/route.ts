import { NextResponse } from "next/server";
import { clientRateLimitKey } from "@/lib/client-address";
import { clearLoginFailures, loginAllowed, recordLoginFailure } from "@/lib/login-rate-limit";
import {
  musicTokenSpeakers,
  musicTokenValid,
  MUSIC_COOKIE,
  signMusicSession,
  UPLOAD_MAX_AGE_SEC,
  uploadEnabled,
} from "@/lib/upload-session";

export const dynamic = "force-dynamic";

function secureCookie(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return new URL(request.url).protocol === "https:";
}

/** Collegamento del telefono con il gettone del QR della musica. Dà un cookie valido solo per la musica. */
export async function POST(request: Request) {
  if (!uploadEnabled()) return NextResponse.json({ error: "Non disponibile" }, { status: 404 });
  const key = `music:${clientRateLimitKey(request.headers)}`;
  const limited = loginAllowed(key);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Troppi tentativi" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }
  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token : "";
  if (!token || !musicTokenValid(token)) {
    recordLoginFailure(key);
    return NextResponse.json({ error: "Non valido" }, { status: 401 });
  }
  clearLoginFailures(key);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(MUSIC_COOKIE, signMusicSession(musicTokenSpeakers(token)), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: UPLOAD_MAX_AGE_SEC,
  });
  return response;
}
