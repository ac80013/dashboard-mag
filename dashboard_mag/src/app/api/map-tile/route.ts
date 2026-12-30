import { NextResponse } from "next/server";
import { parseTile } from "@/lib/presence";
import { requireApiAuth } from "@/lib/require-api-auth";

export const dynamic = "force-dynamic";

const CACHE_MAX = 200;
const CACHE_MS = 14 * 24 * 60 * 60_000;
const cache = new Map<string, { body: ArrayBuffer; at: number }>();

/**
 * GET /api/map-tile?z&x&y – un riquadro della mappa di OpenStreetMap.
 * Passa dall'add-on: il tablet non parla con siti esterni, i riquadri già visti non si richiedono
 * e il server della mappa sa quale programma li chiede (come vogliono le sue regole d'uso).
 */
export async function GET(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const tile = parseTile(params.get("z"), params.get("x"), params.get("y"));
  if (!tile) return NextResponse.json({ error: "Riquadro non valido." }, { status: 400 });
  const key = `${tile.z}/${tile.x}/${tile.y}`;
  const headers = { "Content-Type": "image/png", "Cache-Control": "private, max-age=1209600" };
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return new NextResponse(hit.body, { headers });
  try {
    const res = await fetch(`https://tile.openstreetmap.org/${key}.png`, {
      headers: { "User-Agent": "DashboardMAG (+https://github.com/ac80013/dashboard-mag)" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return new NextResponse(null, { status: 502 });
    const body = await res.arrayBuffer();
    cache.delete(key);
    cache.set(key, { body, at: Date.now() });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
    return new NextResponse(body, { headers });
  } catch {
    return hit ? new NextResponse(hit.body, { headers }) : new NextResponse(null, { status: 502 });
  }
}
