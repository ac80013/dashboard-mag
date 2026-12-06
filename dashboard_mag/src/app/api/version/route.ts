import { NextResponse } from "next/server";
import pkg from "../../../../package.json";
import { requireApiAuth } from "@/lib/require-api-auth";

/** La build dell'add-on può non passare la versione (resta 0.0.0): in quel caso vale package.json. */
function appVersion(): string {
  const env = (process.env.APP_VERSION ?? "").trim();
  if (env && env !== "0.0.0" && env !== "dev") return env;
  return pkg.version;
}

export async function GET() {
  const denied = await requireApiAuth();
  if (denied) return denied;
  return NextResponse.json({ version: appVersion() });
}
