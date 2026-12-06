"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { SettingsGroup, SettingsSecondaryButton } from "@/components/settings/settings-panel";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";

/** Esporta o importa dashboard, stanze, Energia e piantina 3D in un file. */
export function BackupSettings() {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function exportFile() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(withBasePath("/api/backup"), { cache: "no-store" });
      if (!res.ok) throw new Error("export");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dashboard-mag-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMessage({ ok: true, text: t("backup.exported") });
    } catch {
      setMessage({ ok: false, text: t("backup.exportFailed") });
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File) {
    if (!window.confirm(t("backup.importConfirm"))) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(withBasePath("/api/backup"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await file.text(),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; dashboards?: number; rooms?: number };
      if (!res.ok) {
        setMessage({ ok: false, text: res.status === 403 ? t("owner.lockedTitle") : data.error ?? t("backup.importFailed") });
        return;
      }
      setMessage({
        ok: true,
        text: t("backup.imported")
          .replace("{dashboards}", String(data.dashboards ?? 0))
          .replace("{rooms}", String(data.rooms ?? 0)),
      });
    } catch {
      setMessage({ ok: false, text: t("backup.importFailed") });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <SettingsGroup title={t("backup.title")} description={t("backup.hint")}>
      <div className="flex flex-wrap gap-2">
        <SettingsSecondaryButton onClick={() => void exportFile()} disabled={busy}>
          <Download className="h-4 w-4" />
          {t("backup.export")}
        </SettingsSecondaryButton>
        <SettingsSecondaryButton onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload className="h-4 w-4" />
          {t("backup.import")}
        </SettingsSecondaryButton>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t("backup.import")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importFile(file);
          }}
        />
      </div>
      {message ? (
        <p className={message.ok ? "text-sm text-emerald-600 dark:text-emerald-400" : "text-sm text-red-600 dark:text-red-400"}>
          {message.text}
        </p>
      ) : null}
    </SettingsGroup>
  );
}
