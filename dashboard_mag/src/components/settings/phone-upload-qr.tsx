"use client";

import { usePhoneQr } from "@/components/phone-qr";
import { useTranslation } from "@/hooks/use-translation";

/** QR per collegare il telefono alla pagina «Carica» (foto e video del salvaschermo). */
export function PhoneUploadQr() {
  const { t } = useTranslation();
  const { svg, address, state } = usePhoneQr("carica");

  return (
    <div className="rounded-xl bg-white/60 p-3 dark:bg-white/5">
      <p className="text-sm font-semibold">{t("settings.screensaver.folder.phoneTitle")}</p>
      {state === "ok" ? (
        <div className="mt-2 flex items-center gap-4">
          <div
            className="h-36 w-36 shrink-0 rounded-lg bg-white p-1 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svg }}
            aria-label="QR"
          />
          <div className="min-w-0 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
            <p>{t("settings.screensaver.folder.phoneHint")}</p>
            <p className="mt-1 break-all font-mono text-[11px] opacity-70">{address}</p>
          </div>
        </div>
      ) : (
        <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
          {state === "loading"
            ? "…"
            : state === "away"
              ? t("settings.screensaver.folder.phoneAway")
              : t("settings.screensaver.folder.phoneError")}
        </p>
      )}
    </div>
  );
}
