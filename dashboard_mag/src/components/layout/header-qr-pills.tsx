"use client";

import { StatPillCardWidget } from "@/components/widgets/stat-pill-card-widget";
import { useTranslation } from "@/hooks/use-translation";
import { useQrPills } from "@/lib/device-settings";

/**
 * Pagina Musica: le due pillole (Musica e Foto) nella barra in alto, nello stesso stile delle pillole stat.
 * Nelle dashboard le stesse pillole si aggiungono dal «+» (Pillola Musica / Pillola Foto) e hanno le stesse impostazioni
 * delle altre pillole: etichetta, icona, colore, dimensione, fissa in alto o libera sulla dashboard.
 * Si spengono da Impostazioni → Dispositivo.
 */
export function HeaderQrPills(_props: { contentLight?: boolean } = {}) {
  const { t } = useTranslation();
  const enabled = useQrPills();
  if (!enabled) return null;
  return (
    <>
      <StatPillCardWidget
        title={t("qrpill.music")}
        entity_id=""
        label={t("qrpill.music")}
        icon="music"
        color="purple"
        size="sm"
        action="qr_music"
      />
      <StatPillCardWidget
        title={t("qrpill.photos")}
        entity_id=""
        label={t("qrpill.photos")}
        icon="image"
        color="emerald"
        size="sm"
        action="qr_photos"
      />
    </>
  );
}
