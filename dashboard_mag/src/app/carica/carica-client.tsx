"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { ScreensaverFolderPanel } from "@/components/settings/screensaver-folder-panel";
import { ThemeProvider } from "@/components/theme-provider";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";

type Props = { enabled: boolean; allowed: boolean; codeEnabled: boolean };

/** Solo foto e video del salvaschermo: nessun altro collegamento alla dashboard. */
export function CaricaClient({ enabled, allowed, codeEnabled }: Props) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [linking, setLinking] = useState(false);
  const started = useRef(false);

  async function connect(body: { token?: string; code?: string }): Promise<boolean> {
    try {
      const res = await fetch(withBasePath("/api/carica/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) return true;
      setError(res.status === 429 ? t("carica.rateLimited") : res.status === 401 ? t("carica.invalid") : t("carica.error"));
    } catch {
      setError(t("carica.error"));
    }
    return false;
  }

  // Il QR porta con sé un gettone (?k=...): ci si collega da soli, poi si toglie il gettone dall'indirizzo.
  useEffect(() => {
    if (allowed || !enabled || started.current) return;
    const token = new URLSearchParams(window.location.search).get("k");
    if (!token) return;
    started.current = true;
    setLinking(true);
    void connect({ token }).then((ok) => {
      if (ok) window.location.replace(window.location.pathname);
      else setLinking(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, enabled]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    if (await connect({ code })) window.location.reload();
    setPending(false);
  }

  const card = "rounded-2xl bg-white/[0.06] p-4 text-sm text-white/80 ring-1 ring-white/10";
  return (
    <ThemeProvider>
      <main className="relative mx-auto min-h-screen w-full max-w-xl overflow-x-hidden bg-[#0E0D0E] px-4 pb-16 pt-[max(1.25rem,env(safe-area-inset-top))] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.28),transparent_70%)]"
        />
        <div className="relative">
          <header className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/10">
              <ImagePlus className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h1 className="text-2xl font-bold leading-tight tracking-tight">{t("carica.title")}</h1>
              <p className="text-xs text-white/55">{t("carica.subtitle")}</p>
            </div>
          </header>
          {allowed ? (
            <ScreensaverFolderPanel variant="phone" />
          ) : !enabled ? (
            <p className={card}>{t("carica.disabled")}</p>
          ) : linking ? (
            <p className={card}>{t("carica.linking")}</p>
          ) : (
            <div className="space-y-3">
              {error ? <p className={`${card} text-red-300`}>{error}</p> : null}
              <p className={card}>{t("carica.scanQr")}</p>
              {codeEnabled ? (
                <form onSubmit={onSubmit} className={`space-y-3 ${card}`}>
                  <label className="block text-sm font-semibold" htmlFor="carica-code">
                    {t("carica.codeLabel")}
                  </label>
                  <input
                    id="carica-code"
                    type="password"
                    autoComplete="off"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full rounded-xl bg-white/10 px-3 py-3 text-base text-white outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-white/40"
                  />
                  <button
                    type="submit"
                    disabled={pending || code.trim().length === 0}
                    className="w-full rounded-xl bg-white px-4 py-3 text-base font-semibold text-[#111827] disabled:opacity-50"
                  >
                    {t("carica.enter")}
                  </button>
                </form>
              ) : null}
            </div>
          )}
        </div>
      </main>
    </ThemeProvider>
  );
}
