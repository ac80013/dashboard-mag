"use client";

import { usePathname } from "next/navigation";
import { ScreenStage, useScreenViewport, useStageGeometry } from "@/components/screen-stage";
import { isDashboardPagePath } from "@/lib/page-background-path";
import { pageGeometry } from "@/lib/screen-stage";
import { useGlobalStage } from "@/lib/stage-store";

/**
 * Guscio dell'app: tutte le pagine (dashboard, stanze, musica, impostazioni…) vivono nella stessa tela di
 * misura fissa, che si ingrandisce o rimpicciolisce in proporzione allo schermo. Così barra laterale,
 * intestazione e card hanno la stessa grandezza ovunque.
 */
export function AppStage({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const viewport = useScreenViewport();
  const { stage, hidden } = useGlobalStage();
  const fitted = useStageGeometry(viewport, stage);
  const geometry = pageGeometry(fitted, isDashboardPagePath(pathname));
  return (
    <ScreenStage geometry={geometry} hidden={hidden}>
      {children}
    </ScreenStage>
  );
}
