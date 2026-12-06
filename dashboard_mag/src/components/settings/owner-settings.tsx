"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import {
  SettingsField,
  SettingsGroup,
  SettingsInput,
  SettingsPrimaryButton,
  SettingsSecondaryButton,
} from "@/components/settings/settings-panel";
import { useTranslation } from "@/hooks/use-translation";
import { lockOwner, removePin, savePin, useOwnerState } from "@/lib/owner-client";

/**
 * Modalità cliente: un PIN unico, salvato sul server, che blocca Impostazioni e modifiche
 * su tutti i dispositivi. Si vede solo da sbloccati.
 */
export function OwnerSettings() {
  const { t } = useTranslation();
  const owner = useOwnerState();
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!owner.loaded) return null;

  async function save() {
    if (busy) return;
    setBusy(true);
    const result = await savePin(pin);
    setBusy(false);
    if (result.ok) {
      setPin("");
      setMessage({ ok: true, text: owner.pinSet ? t("owner.changed") : t("owner.enabled") });
    } else {
      setMessage({ ok: false, text: result.error && result.error !== "error" ? result.error : t("owner.error") });
    }
  }

  async function disable() {
    if (busy) return;
    if (typeof window !== "undefined" && !window.confirm(t("owner.disableConfirm"))) return;
    setBusy(true);
    const ok = await removePin();
    setBusy(false);
    setMessage(ok ? { ok: true, text: t("owner.disabled") } : { ok: false, text: t("owner.error") });
  }

  return (
    <SettingsGroup title={t("owner.title")} description={owner.pinSet ? t("owner.onHint") : t("owner.offHint")}>
      <SettingsField
        label={owner.pinSet ? t("owner.newPin") : t("owner.choosePin")}
        hint={t("owner.pinRules")}
        htmlFor="owner-pin"
      >
        <SettingsInput
          id="owner-pin"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setMessage(null);
          }}
          className="max-w-xs"
        />
      </SettingsField>
      <div className="flex flex-wrap gap-2">
        <SettingsPrimaryButton onClick={() => void save()} disabled={busy || pin.length < 4}>
          <Lock className="h-4 w-4" />
          {owner.pinSet ? t("owner.change") : t("owner.enable")}
        </SettingsPrimaryButton>
        {owner.pinSet ? (
          <>
            <SettingsSecondaryButton onClick={() => lockOwner()}>{t("owner.lockNow")}</SettingsSecondaryButton>
            <SettingsSecondaryButton onClick={() => void disable()} disabled={busy}>
              {t("owner.disable")}
            </SettingsSecondaryButton>
          </>
        ) : null}
      </div>
      {message ? (
        <p className={message.ok ? "text-sm text-emerald-600 dark:text-emerald-400" : "text-sm text-red-600 dark:text-red-400"}>
          {message.text}
        </p>
      ) : null}
    </SettingsGroup>
  );
}
