import { headers } from "next/headers";
import { requestIsAuthorized } from "@/lib/auth-policy";
import { musicAuthorized, uploadEnabled } from "@/lib/upload-session";
import { MusicaClient } from "./musica-client";

export const dynamic = "force-dynamic";

/** Pagina per il telefono (rete di casa): solo musica, collegata col QR della pagina Musica. */
export default async function MusicaPage() {
  const incoming = await headers();
  const request = new Request("http://internal/musica", { headers: incoming });
  const allowed = requestIsAuthorized(request) || musicAuthorized(request);
  return <MusicaClient enabled={uploadEnabled()} allowed={allowed} />;
}
