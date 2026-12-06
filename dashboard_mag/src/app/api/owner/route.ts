import { NextResponse } from "next/server";
import { clientRateLimitKey } from "@/lib/client-address";
import { clearLoginFailures, loginAllowed, recordLoginFailure } from "@/lib/login-rate-limit";
import {
  PIN_MAX,
  PIN_MIN,
  checkPin,
  clearPin,
  isPinSet,
  issueOwnerToken,
  ownerAllowed,
  setPin,
  validPinFormat,
} from "@/lib/owner-pin";
import { requireApiAuth } from "@/lib/require-api-auth";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** GET /api/owner – stato della modalità cliente: { pinSet, unlocked }. */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const pinSet = isPinSet();
  return NextResponse.json({ pinSet, unlocked: !pinSet || ownerAllowed(request) }, { headers: noStore });
}

/**
 * POST /api/owner
 *   { action: "unlock", pin }            → { token, expiresAt }
 *   { action: "set", pin }               → imposta o cambia il PIN (serve essere sbloccati)
 *   { action: "clear" }                  → toglie il PIN (serve essere sbloccati)
 */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  let body: { action?: string; pin?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const key = `owner:${clientRateLimitKey(request.headers)}`;

  if (body.action === "unlock") {
    const limited = loginAllowed(key);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many attempts", code: "rate_limited", retryAfterSec: limited.retryAfterSec },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
      );
    }
    if (!isPinSet()) return NextResponse.json({ ok: true, token: null, expiresAt: null }, { headers: noStore });
    if (typeof body.pin !== "string" || !checkPin(body.pin)) {
      recordLoginFailure(key);
      return NextResponse.json({ error: "Wrong PIN", code: "wrong_pin" }, { status: 401 });
    }
    clearLoginFailures(key);
    const issued = issueOwnerToken();
    return NextResponse.json({ ok: true, ...issued }, { headers: noStore });
  }

  if (isPinSet() && !ownerAllowed(request)) {
    return NextResponse.json({ error: "Locked", code: "owner_locked" }, { status: 403 });
  }

  if (body.action === "set") {
    if (!validPinFormat(body.pin)) {
      return NextResponse.json(
        { error: `PIN di ${PIN_MIN}-${PIN_MAX} caratteri (lettere e numeri)`, code: "bad_format" },
        { status: 400 }
      );
    }
    try {
      setPin(body.pin);
    } catch (err) {
      console.error("[POST /api/owner set]", err);
      return NextResponse.json({ error: "Salvataggio non riuscito" }, { status: 500 });
    }
    const issued = issueOwnerToken();
    return NextResponse.json({ ok: true, ...issued }, { headers: noStore });
  }

  if (body.action === "clear") {
    try {
      clearPin();
    } catch (err) {
      console.error("[POST /api/owner clear]", err);
      return NextResponse.json({ error: "Operazione non riuscita" }, { status: 500 });
    }
    return NextResponse.json({ ok: true }, { headers: noStore });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
