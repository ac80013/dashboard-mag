"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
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

  return (
    <ThemeProvider>
      <main className="mx-auto min-h-screen w-full max-w-xl bg-[#f4f4f6] px-4 py-6 text-[#111827] dark:bg-[#0E0D0E] dark:text-[#f3f4f6]">
        <h1 className="mb-1 text-[26px] font-bold leading-tight tracking-[-0.02em]">{t("carica.title")}</h1>
        <p className="mb-4 text-sm text-[#4b5563] dark:text-[#a1a1aa]">{t("carica.subtitle")}</p>
        {allowed ? (
          <ScreensaverFolderPanel />
        ) : !enabled ? (
          <p className="rounded-[14px] bg-white p-4 text-sm dark:bg-[#1b1a21]">{t("carica.disabled")}</p>
        ) : linking ? (
          <p className="rounded-[14px] bg-white p-4 text-sm dark:bg-[#1b1a21]">{t("carica.linking")}</p>
        ) : (
          <div className="space-y-3">
            {error ? (
              <p className="rounded-[14px] bg-white p-4 text-sm text-red-600 dark:bg-[#1b1a21] dark:text-red-400">{error}</p>
            ) : null}
            <p className="rounded-[14px] bg-white p-4 text-sm dark:bg-[#1b1a21]">{t("carica.scanQr")}</p>
            {codeEnabled ? (
              <form onSubmit={onSubmit} className="space-y-3 rounded-[14px] bg-white p-4 dark:bg-[#1b1a21]">
                <label className="block text-sm font-semibold" htmlFor="carica-code">
                  {t("carica.codeLabel")}
                </label>
                <input
                  id="carica-code"
                  type="password"
                  autoComplete="off"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-transparent px-3 py-3 text-base dark:border-white/15"
                />
                <button
                  type="submit"
                  disabled={pending || code.trim().length === 0}
                  className="w-full rounded-xl bg-[#111827] px-4 py-3 text-base font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-[#111827]"
                >
                  {t("carica.enter")}
                </button>
              </form>
            ) : null}
          </div>
        )}
      </main>
    </ThemeProvider>
  );
}
