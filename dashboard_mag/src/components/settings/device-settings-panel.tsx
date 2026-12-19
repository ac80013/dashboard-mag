"use client";

import { useCallback, useEffect, useState } from "react";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useTranslation } from "@/hooks/use-translation";
import { SettingsInput, SettingsSelect, SettingsToggle } from "@/components/settings/settings-panel";
import { SettingsBlockLabel, SettingsGroup, SettingsRow, SettingsSegment } from "@/components/settings/settings-chrome";
import {
  NAV_POSITIONS,
  setDeviceDashboardId,
  setHideHaBar,
  setQrPills,
  useQrPills,
  setKioskMode,
  setLowQuality3D,
  setNavPosition,
  useDeviceDashboardId,
  useHideHaBar,
  useKioskMode,
  useLowQuality3D,
  useNavPosition,
  type NavPosition,
} from "@/lib/device-settings";
import { insideHa, openHaMenu } from "@/lib/ha-chrome";
import { withBasePath } from "@/lib/base-path";
import { resetSharedLayout } from "@/lib/device-layout-sync";

type DashboardItem = { id: string; name: string; createdAt: string };

/** Copia anche le posizioni libere delle card (salvate nel browser di questo tablet). */
function copyLocalPositions(fromId: string, toId: string) {
  if (typeof window === "undefined") return;
  try {
    const entries: [string, string][] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.includes(fromId)) {
        const value = window.localStorage.getItem(key);
        if (value != null) entries.push([key, value]);
      }
    }
    for (const [key, value] of entries) window.localStorage.setItem(key.split(fromId).join(toId), value);
  } catch {
    // ignore
  }
}

/** Barra di navigazione, modalità tablet e scelta/gestione delle dashboard per questo dispositivo. */
export function DeviceSettingsPanel() {
  const { t } = useTranslation();
  const navPosition = useNavPosition();
  const kiosk = useKioskMode();
  const lowQuality3D = useLowQuality3D();
  const fullscreen = useFullscreen();
  const hideHaBar = useHideHaBar();
  const qrPills = useQrPills();
  // La voce serve solo dentro Home Assistant (la barra c'è solo lì): la pagina aperta da sola non la mostra.
  const [inHaPanel, setInHaPanel] = useState(false);
  useEffect(() => {
    setInHaPanel(insideHa());
  }, [hideHaBar]);
  const deviceDashboardId = useDeviceDashboardId();
  const [items, setItems] = useState<DashboardItem[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [copyFrom, setCopyFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboards", { cache: "no-store" });
      if (!res.ok) return;
      const list = (await res.json()) as DashboardItem[];
      setItems([...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const primaryId = items[0]?.id ?? null;
  const activeId = deviceDashboardId && items.some((d) => d.id === deviceDashboardId) ? deviceDashboardId : primaryId;

  async function call(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } catch {
      setError(t("devdash.error"));
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const name = newName.trim() || t("devdash.newDefault");
    await call(async () => {
      const res = await fetch("/api/dashboards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("create");
      const created = (await res.json()) as { id: string };
      if (copyFrom) {
        const srcRes = await fetch(`/api/dashboards/${encodeURIComponent(copyFrom)}`, { cache: "no-store" });
        if (srcRes.ok) {
          const src = await srcRes.json();
          await fetch(`/api/dashboards/${encodeURIComponent(created.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              theme: src.theme,
              layout: src.layout,
              widgets: src.widgets,
              background: src.background,
              backgroundLight: src.backgroundLight,
              backgroundDark: src.backgroundDark,
              welcomeTitle: src.welcomeTitle,
              welcomeSubtitle: src.welcomeSubtitle,
              roomCardSize: src.roomCardSize,
            }),
          });
          copyLocalPositions(copyFrom, created.id);
        }
      }
      setNewName("");
      setCopyFrom("");
    });
  }

  async function duplicate(item: DashboardItem) {
    setNewName("");
    await call(async () => {
      const res = await fetch("/api/dashboards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: `${item.name} ${t("devdash.copySuffix")}` }),
      });
      if (!res.ok) throw new Error("dup");
      const created = (await res.json()) as { id: string };
      const srcRes = await fetch(`/api/dashboards/${encodeURIComponent(item.id)}`, { cache: "no-store" });
      if (srcRes.ok) {
        const src = await srcRes.json();
        await fetch(`/api/dashboards/${encodeURIComponent(created.id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            theme: src.theme,
            layout: src.layout,
            widgets: src.widgets,
            background: src.background,
            backgroundLight: src.backgroundLight,
            backgroundDark: src.backgroundDark,
            welcomeTitle: src.welcomeTitle,
            welcomeSubtitle: src.welcomeSubtitle,
            roomCardSize: src.roomCardSize,
          }),
        });
        copyLocalPositions(item.id, created.id);
      }
    });
  }

  async function rename(id: string) {
    const name = renameValue.trim();
    if (!name) return;
    await call(async () => {
      const res = await fetch(`/api/dashboards/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error("rename");
      setRenamingId(null);
    });
  }

  async function remove(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    await call(async () => {
      const res = await fetch(`/api/dashboards/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete");
      if (deviceDashboardId === id) setDeviceDashboardId(null);
    });
  }

  function linkFor(id: string): string {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}${withBasePath("/dashboards")}?dashboard=${id}`;
  }

  async function copyLink(id: string) {
    try {
      await navigator.clipboard.writeText(linkFor(id));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
    } catch {
      window.prompt(t("devdash.link"), linkFor(id));
    }
  }

  const btn =
    "inline-flex h-10 items-center rounded-xl px-3 text-sm font-medium text-[#4b5563] hover:bg-black/5 disabled:opacity-40 dark:text-[#c4c4cc] dark:hover:bg-white/10";
  const btnPrimary =
    "inline-flex h-10 items-center rounded-xl bg-brand px-3.5 text-sm font-semibold text-white disabled:opacity-40 dark:bg-brand-muted dark:text-[rgb(var(--brand-on-muted))]";

  const [layoutNote, setLayoutNote] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  /** La disposizione è una sola per dashboard: si cancella per tutti e le card si risistemano da sole. */
  async function resetLayout() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    setLayoutNote(null);
    const ok = await resetSharedLayout(activeId ?? "");
    if (!ok) {
      setLayoutNote("Non sono riuscito a ripristinarla.");
      return;
    }
    setLayoutNote("Fatto: le card si risistemano da sole la prossima volta che apri la dashboard.");
  }

  return (
    <div>
      <SettingsBlockLabel>{t("navpos.title")}</SettingsBlockLabel>
      <SettingsGroup>
        <SettingsRow title={t("navpos.title")} hint={t("navpos.hint")}>
          <SettingsSegment<NavPosition>
            label={t("navpos.title")}
            value={navPosition}
            onChange={setNavPosition}
            options={NAV_POSITIONS.map((id) => ({ id, label: t(`navpos.${id}`) }))}
          />
        </SettingsRow>
        <SettingsRow title={t("kiosk.title")} hint={t("kiosk.hint")}>
          <SettingsToggle checked={kiosk} onChange={setKioskMode} label={t("kiosk.title")} compact />
        </SettingsRow>
        {inHaPanel ? (
          <SettingsRow title={t("habar.title")} hint={t("habar.hint")}>
            {hideHaBar ? (
              <button type="button" className={btn} onClick={() => openHaMenu()}>
                {t("habar.menu")}
              </button>
            ) : null}
            <SettingsToggle checked={hideHaBar} onChange={setHideHaBar} label={t("habar.title")} compact />
          </SettingsRow>
        ) : null}
        <SettingsRow title={t("qrpill.settingTitle")} hint={t("qrpill.settingHint")}>
          <SettingsToggle checked={qrPills} onChange={setQrPills} label={t("qrpill.settingTitle")} compact />
        </SettingsRow>
        {fullscreen.supported ? (
          <SettingsRow title={t("fullscreen.title")} hint={t("fullscreen.hint")}>
            <button
              type="button"
              onClick={fullscreen.toggle}
              className="inline-flex h-10 items-center rounded-xl bg-brand px-3.5 text-sm font-semibold text-white dark:bg-brand-muted dark:text-[rgb(var(--brand-on-muted))]"
            >
              {fullscreen.active ? t("nav.exitFullscreen") : t("nav.fullscreen")}
            </button>
          </SettingsRow>
        ) : null}
        <SettingsRow title={t("quality3d.title")} hint={t("quality3d.hint")}>
          <SettingsToggle checked={lowQuality3D} onChange={setLowQuality3D} label={t("quality3d.title")} compact />
        </SettingsRow>
      </SettingsGroup>

      <SettingsBlockLabel>{t("devdash.title")}</SettingsBlockLabel>
      <SettingsGroup>
        {items.map((item, index) => {
          const isActive = item.id === activeId;
          return (
            <SettingsRow
              key={item.id}
              title={index === 0 ? `${item.name} · ${t("devdash.primary")}` : item.name}
              hint={isActive ? t("devdash.thisDevice") : undefined}
            >
              {renamingId === item.id ? (
                <>
                  <SettingsInput
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void rename(item.id);
                    }}
                    autoFocus
                  />
                  <button type="button" className={btnPrimary} disabled={busy} onClick={() => void rename(item.id)}>
                    {t("devdash.save")}
                  </button>
                  <button type="button" className={btn} onClick={() => setRenamingId(null)}>
                    {t("devdash.cancel")}
                  </button>
                </>
              ) : (
                <>
                  {isActive ? null : (
                    <button type="button" className={btnPrimary} onClick={() => setDeviceDashboardId(item.id === primaryId ? null : item.id)}>
                      {t("devdash.use")}
                    </button>
                  )}
                  <button type="button" className={btn} onClick={() => void copyLink(item.id)}>
                    {copiedId === item.id ? t("devdash.copied") : t("devdash.copy")}
                  </button>
                  <button
                    type="button"
                    className={btn}
                    onClick={() => {
                      setRenamingId(item.id);
                      setRenameValue(item.name);
                    }}
                  >
                    {t("devdash.rename")}
                  </button>
                  <button type="button" className={btn} disabled={busy} onClick={() => void duplicate(item)}>
                    {t("devdash.duplicate")}
                  </button>
                  {items.length > 1 ? (
                    <button type="button" className={btn} disabled={busy} onClick={() => void remove(item.id)}>
                      {confirmDeleteId === item.id ? t("devdash.deleteConfirm") : t("devdash.delete")}
                    </button>
                  ) : null}
                </>
              )}
            </SettingsRow>
          );
        })}
        <SettingsRow title={t("devdash.create")} hint={t("devdash.footnote")}>
          <SettingsInput
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("devdash.newName")}
          />
          <SettingsSelect value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label={t("devdash.copyFrom")}>
            <option value="">{t("devdash.empty")}</option>
            {items.map((d) => (
              <option key={d.id} value={d.id}>
                {t("devdash.copyFrom")}: {d.name}
              </option>
            ))}
          </SettingsSelect>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void create()}>
            {t("devdash.create")}
          </button>
        </SettingsRow>
      </SettingsGroup>
      <SettingsBlockLabel>Disposizione delle card</SettingsBlockLabel>
      <SettingsGroup>
        <SettingsRow
          title="Rimetti le card al loro posto"
          hint="La disposizione è una sola, uguale su ogni dispositivo: cambia solo la grandezza, in proporzione allo schermo. Se è venuta male, cancellala: le card si risistemano da sole e questo schermo diventa il riferimento."
        >
          <button type="button" className={btn} onClick={() => void resetLayout()}>
            {confirmReset ? "Conferma: ripristina" : "Ripristina disposizione"}
          </button>
        </SettingsRow>
      </SettingsGroup>
      {layoutNote ? <p className="mt-2 px-1 text-sm text-gray-600 dark:text-gray-300">{layoutNote}</p> : null}
      {error ? <p className="mt-2 px-1 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
