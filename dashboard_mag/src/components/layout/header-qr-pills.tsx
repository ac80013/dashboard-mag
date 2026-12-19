"use client";

import { StatPillCardWidget } from "@/components/widgets/stat-pill-card-widget";
import { useTranslation } from "@/hooks/use-translation";
import { useQrPills } from "@/lib/device-settings";

/**
 * Dashboard e pagina Musica: le due pillole (Musica e Foto) sono sempre nella barra in alto, nello stile delle pillole stat,
 * e non contano nel limite delle pillole fissate. Se nella dashboard c'è già una Pillola Musica/Foto aggiunta dal «+»
 * (con le impostazioni delle pillole stat) quella automatica non compare. Si spengono da Impostazioni → Dispositivo.
 */
export function HeaderQrPills({ skip }: { contentLight?: boolean; skip?: string[] } = {}) {
  const { t } = useTranslation();
  const enabled = useQrPills();
  if (!enabled) return null;
  return (
    <>
      {skip?.includes("qr_music") ? null : (
      <StatPillCardWidget
        title={t("qrpill.music")}
        entity_id=""
        label={t("qrpill.music")}
        icon="music"
        color="purple"
        size="sm"
        action="qr_music"
      />
      )}
      {skip?.includes("qr_photos") ? null : (
      <StatPillCardWidget
        title={t("qrpill.photos")}
        entity_id=""
        label={t("qrpill.photos")}
        icon="image"
        color="emerald"
        size="sm"
        action="qr_photos"
      />
      )}
    </>
  );
}
