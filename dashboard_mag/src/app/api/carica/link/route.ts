import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/require-api-auth";
import { signUploadSession, uploadEnabled } from "@/lib/upload-session";

export const dynamic = "force-dynamic";

/** Gettone per il QR. Solo dalla dashboard già autenticata (tablet / Impostazioni). */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  if (!uploadEnabled()) return NextResponse.json({ error: "Non disponibile" }, { status: 404 });
  return NextResponse.json({ token: signUploadSession() }, { headers: { "Cache-Control": "no-store" } });
}
