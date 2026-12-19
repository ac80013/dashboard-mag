"use client";

import { useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";

/** Indirizzo di casa (rete locale): IP privato, nome .local o nome senza punti. */
function isHomeHost(host: string): boolean {
  if (/^(10|127)\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^\[?[0-9a-f:]+\]?$/i.test(host) && host.includes(":")) return true;
  return host.endsWith(".local") || !host.includes(".");
}

/** QR per collegare il telefono alla pagina «Carica»: niente da scrivere, solo rete di casa. */
export function PhoneUploadQr() {
  const { t } = useTranslation();
  const [svg, setSvg] = useState("");
  const [address, setAddress] = useState("");
  const [state, setState] = useState<"loading" | "ok" | "away" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    const host = window.location.hostname;
    if (!isHomeHost(host)) {
      setState("away");
      return;
    }
    void (async () => {
      try {
        const res = await fetch(withBasePath("/api/carica/link"), { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const { token } = (await res.json()) as { token: string };
        const hostPart = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
        // Percorso corto, senza prefisso Ingress: dalla porta 3000 ci pensa nginx a portarlo alla pagina giusta.
        const base = `http://${hostPart}:3000/carica`;
        const qr = qrcode(0, "M");
        qr.addData(`${base}?k=${encodeURIComponent(token)}`);
        qr.make();
        if (cancelled) return;
        setSvg(qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
        setAddress(base);
        setState("ok");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
