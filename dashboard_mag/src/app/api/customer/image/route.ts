import { requireApiAuth } from "@/lib/require-api-auth";
import { processImageUpload } from "@/lib/process-image-upload";

/** Carica un'immagine (campo «file») senza PIN: serve alla pagina «Personalizza» (immagine fissa del salvaschermo). */
export async function POST(request: Request) {
  const denied = await requireApiAuth(request);
  if (denied) return denied;
  return processImageUpload(request);
}
