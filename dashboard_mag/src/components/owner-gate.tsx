"use client";

import { useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { unlockOwner, useOwnerState } from "@/lib/owner-client";
import { useTranslation } from "@/hooks/use-translation";

/** Schermata del PIN: usata per bloccare le Impostazioni quando la modalità cliente è attiva. */
export function OwnerPinForm({ onUnlocked, autoFocus = true }: { onUnlocked?: () => void; autoFocus?: boolean }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!pin || busy) return;
    setBusy(true);
    const result = await unlockOwner(pin);
    setBusy(false);
    if (result.ok) {
      setPin("");
      setError(null);
      onUnlocked?.();
      return;
    }
    setPin("");
    if (result.code === "rate_limited") setError(t("owner.tooMany"));
    else if (result.code === "wrong_pin") setError(t("owner.wrong"));
    else setError(t("owner.error"));
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="w-full"
    >
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        value={pin}
        onChange={(e) => {
          setPin(e.target.value);
          setError(null);
        }}
        placeholder={t("owner.placeholder")}
        aria-label={t("owner.placeholder")}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-center text-lg tracking-[0.3em] text-gray-900 placeholder:tracking-normal placeholder-gray-500 dark:border-white/20 dark:bg-white/5 dark:text-gray-100"
      />
      {error ? <p className="mt-2 text-center text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || !pin}
        className="mt-3 w-full rounded-lg px-3 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        style={{ backgroundColor: "#4700B5" }}
      >
        {t("owner.unlock")}
      </button>
    </form>
  );
}

/** Mostra i figli solo se la modalità cliente è spenta o il dispositivo è sbloccato con il PIN. */
export function OwnerGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const owner = useOwnerState();
  if (!owner.loaded) return null;
  if (!owner.pinSet || owner.unlocked) return <>{children}</>;
  return (
    <div className="flex h-full min-h-0 flex-1 items-center justify-center px-6">
      <div className="w-full max-w-xs rounded-2xl border border-gray-200 bg-white/90 p-6 shadow-xl dark:border-white/10 dark:bg-gray-900/90">
        <div className="mb-4 flex flex-col items-center gap-2 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#4700B5]/10 text-[#4700B5] dark:text-[#b79bf0]">
            <Lock className="h-5 w-5" />
          </span>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{t("owner.lockedTitle")}</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">{t("owner.lockedHint")}</p>
        </div>
        <OwnerPinForm />
      </div>
    </div>
  );
}
