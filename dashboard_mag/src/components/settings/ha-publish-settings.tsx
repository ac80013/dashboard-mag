"use client";

import { useCallback, useEffect, useState } from "react";
import { LayoutPanelTop, Trash2 } from "lucide-react";
import { SettingsGroup, SettingsPrimaryButton, SettingsSecondaryButton } from "@/components/settings/settings-panel";
import { useTranslation } from "@/hooks/use-translation";
import { withBasePath } from "@/lib/base-path";

type Item = { id: string; name: string; urlPath: string | null; published: boolean };
type Status = { available: boolean; reachable?: boolean; items: Item[] };

/** Pubblica le dashboard tra le Plance di Home Assistant (una plancia a tutto schermo per ciascuna). */
export function HaPublishSettings() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(withBasePath("/api/ha/publish"), { cache: "no-store" });
      if (!res.ok) return;
      setStatus((await res.json()) as Status);
    } catch {
      // resta lo stato precedente
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function explain(code: string | undefined, error: string | undefined): string {
    if (code === "no_mount") return t("publish.noMount");
    if (code === "ha_unauthorized") return t("publish.unauthorized");
    return t("publish.failed").replace("{error}", error ?? "?");
  }

  async function run(method: "POST" | "DELETE", item: Item) {
    setBusyId(item.id);
    setMessage(null);
    try {
      const res = await fetch(withBasePath("/api/ha/publish"), {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dashboardId: item.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        urlPath?: string;
        needsRestart?: boolean;
      };
      if (!res.ok) {
        setMessage({ ok: false, text: res.status === 403 ? t("owner.lockedTitle") : explain(data.code, data.error) });
        return;
      }
      if (method === "POST") {
        const done = t("publish.done").replace("{path}", item.name);
        setMessage({ ok: true, text: data.needsRestart ? `${done} ${t("publish.restart")}` : done });
      } else {
        setMessage({ ok: true, text: t("publish.removed") });
      }
      await load();
    } catch {
      setMessage({ ok: false, text: t("publish.failed").replace("{error}", "rete") });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SettingsGroup title={t("publish.title")} description={t("publish.hint")}>
      {status && !status.available ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("publish.notAddon")}</p>
      ) : null}
      {status?.available && status.items.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("publish.empty")}</p>
      ) : null}
      {status?.available ? (
        <ul className="space-y-2">
          {status.items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgba(17,24,39,0.08)] px-3 py-2 dark:border-white/10"
            >
              <span className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                <LayoutPanelTop className="h-4 w-4 opacity-60" />
                {item.name}
                {item.published ? (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                    {t("publish.published")}
                  </span>
                ) : null}
              </span>
              <span className="flex gap-2">
                <SettingsPrimaryButton onClick={() => void run("POST", item)} disabled={busyId !== null}>
                  {item.published ? t("publish.update") : t("publish.publish")}
                </SettingsPrimaryButton>
                {item.published ? (
                  <SettingsSecondaryButton onClick={() => void run("DELETE", item)} disabled={busyId !== null}>
                    <Trash2 className="h-4 w-4" />
                    {t("publish.remove")}
                  </SettingsSecondaryButton>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {status?.available && status.reachable === false ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">{t("publish.unreachable")}</p>
      ) : null}
      {message ? (
        <p className={message.ok ? "text-sm text-emerald-600 dark:text-emerald-400" : "text-sm text-red-600 dark:text-red-400"}>
          {message.text}
        </p>
      ) : null}
    </SettingsGroup>
  );
}
