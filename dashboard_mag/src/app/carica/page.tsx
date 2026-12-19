import { headers } from "next/headers";
import { requestIsAuthorized } from "@/lib/auth-policy";
import { codeEnabled, uploadAuthorized, uploadEnabled } from "@/lib/upload-session";
import { CaricaClient } from "./carica-client";

export const dynamic = "force-dynamic";

/** Pagina per il telefono (rete di casa): solo aggiungere o togliere foto e video del salvaschermo. */
export default async function CaricaPage() {
  const incoming = await headers();
  const request = new Request("http://internal/carica", { headers: incoming });
  const allowed = requestIsAuthorized(request) || uploadAuthorized(request);
  return <CaricaClient enabled={uploadEnabled()} allowed={allowed} codeEnabled={codeEnabled()} />;
}
