"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import {
  ScreensaverEnableToggle,
  ScreensaverSettings,
  useScreensaverEnabledToggle,
} from "@/components/settings/screensaver-settings";
import type { HaEntity } from "@/components/settings/ha-connection-settings";
import { SettingsGroup, SettingsScreenTitle } from "@/components/settings/settings-chrome";
import { useTranslation } from "@/hooks/use-translation";
import { deviceDashboardApiUrl } from "@/lib/device-settings";
import { isImmichSourceReady, isPexelsSourceReady } from "@/lib/screensaver-media-source";
import { DEFAULT_SCREENSAVER_CLOCK_COLOR, type ScreensaverClockColor } from "@/lib/screensaver-clock-color";
import { DEFAULT_SCREENSAVER_CLOCK_POSITION, type ScreensaverClockPosition } from "@/lib/screensaver-clock-position";
import { DEFAULT_SCREENSAVER_CLOCK_SIZE, type ScreensaverClockSize } from "@/lib/screensaver-clock-size";
import { DEFAULT_SCREENSAVER_CLOCK_WEIGHT, type ScreensaverClockWeight } from "@/lib/screensaver-clock-weight";
import { useCardStyleStore } from "@/stores/card-style-store";
import { useGlassDensityStore } from "@/stores/glass-density-store";
import { hydrateImmichStore, useImmichStore } from "@/stores/immich-store";
import { useLanguageStore } from "@/stores/language-store";
import {
  getScreensaverBackgroundImage,
  getScreensaverClock24h,
  getScreensaverClockColor,
  getScreensaverClockPosition,
  getScreensaverClockSize,
  getScreensaverClockWeight,
  getScreensaverDelaySeconds,
  getScreensaverFootballEntityId,
  getScreensaverMediaSource,
  getScreensaverMusicEntityId,
  getScreensaverPexelsApiKey,
  getScreensaverPexelsEnabled,
  getScreensaverWeatherEntityId,
  setScreensaverBackgroundImage,
  setScreensaverClock24h,
  setScreensaverClockColor,
  setScreensaverClockPosition,
  setScreensaverClockSize,
  setScreensaverClockWeight,
  setScreensaverDelaySeconds,
  setScreensaverFootballEntityId,
  setScreensaverMediaSource,
  setScreensaverMusicEntityId,
  setScreensaverWeatherEntityId,
  type ScreensaverMediaSource,
} from "@/stores/screensaver-store";
import { useThemeStore } from "@/stores/theme-store";
import { useUiSoundStore } from "@/stores/ui-sound-store";

type Slot = "both" | "light" | "dark";

/**
 * Pagina «Personalizza» (tasto nella barra): aspetto (tema, colori, sfondo) e salvaschermo.
 * Serve anche al cliente con la modalità PIN attiva: usa solo le rotte /api/customer/*
 * e le foto del salvaschermo, che non chiedono il PIN.
 */
export default function PersonalizzaPage() {
  const { t } = useTranslation();
  const router = useRouter();

  // Aspetto
  const { mode, setMode, accent, setAccent } = useThemeStore();
  const glassDensity = useGlassDensityStore((s) => s.density);
  const setGlassDensity = useGlassDensityStore((s) => s.setDensity);
  const cardStyle = useCardStyleStore((s) => s.style);
  const setCardStyle = useCardStyleStore((s) => s.setStyle);
  const { language, setLanguage } = useLanguageStore();
  const uiSoundEnabled = useUiSoundStore((s) => s.enabled);
  const setUiSoundEnabled = useUiSoundStore((s) => s.setEnabled);

  // Sfondo della dashboard di questo dispositivo
  const [dashboardId, setDashboardId] = useState<string | null>(null);
  const [pageBackground, setPageBackground] = useState<string | null>(null);
  const [pageBackgroundLight, setPageBackgroundLight] = useState<string | null>(null);
  const [pageBackgroundDark, setPageBackgroundDark] = useState<string | null>(null);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingBgLight, setUploadingBgLight] = useState(false);
  const [uploadingBgDark, setUploadingBgDark] = useState(false);

  // Salvaschermo
  const [delaySeconds, setDelaySecondsState] = useState(0);
  const [background, setBackgroundState] = useState("");
  const [uploadingScreensaverBg, setUploadingScreensaverBg] = useState(false);
  const [clock24h, setClock24hState] = useState(true);
  const [clockPosition, setClockPositionState] = useState<ScreensaverClockPosition>(DEFAULT_SCREENSAVER_CLOCK_POSITION);
  const [clockSize, setClockSizeState] = useState<ScreensaverClockSize>(DEFAULT_SCREENSAVER_CLOCK_SIZE);
  const [clockWeight, setClockWeightState] = useState<ScreensaverClockWeight>(DEFAULT_SCREENSAVER_CLOCK_WEIGHT);
  const [clockColor, setClockColorState] = useState<ScreensaverClockColor>(DEFAULT_SCREENSAVER_CLOCK_COLOR);
  const [weatherEntityId, setWeatherEntityIdState] = useState<string | null>(null);
  const [footballEntityId, setFootballEntityIdState] = useState<string | null>(null);
  const [musicEntityId, setMusicEntityIdState] = useState<string | null>(null);
  const [mediaSource, setMediaSourceState] = useState<ScreensaverMediaSource>("custom");
  const [pexelsEnabled, setPexelsEnabled] = useState(false);
  const [pexelsEnvConfigured, setPexelsEnvConfigured] = useState(false);
  const [immichEnvKeyConfigured, setImmichEnvKeyConfigured] = useState(false);
  const [immichEnvUrlConfigured, setImmichEnvUrlConfigured] = useState(false);
  const [entities, setEntities] = useState<HaEntity[]>([]);
  const immich = useImmichStore();

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch(deviceDashboardApiUrl());
      const data = (await res.json()) as {
        id?: string;
        background?: string | null;
        backgroundLight?: string | null;
        backgroundDark?: string | null;
      } | null;
      if (data?.id) {
        setDashboardId(data.id);
        setPageBackground(data.background ?? null);
        setPageBackgroundLight(data.backgroundLight ?? null);
        setPageBackgroundDark(data.backgroundDark ?? null);
      }
    } catch {
      // nessuna dashboard
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    hydrateImmichStore();
    setDelaySecondsState(getScreensaverDelaySeconds());
    setBackgroundState(getScreensaverBackgroundImage());
    setClock24hState(getScreensaverClock24h());
    setClockPositionState(getScreensaverClockPosition());
    setClockSizeState(getScreensaverClockSize());
    setClockWeightState(getScreensaverClockWeight());
    setClockColorState(getScreensaverClockColor());
    setWeatherEntityIdState(getScreensaverWeatherEntityId());
    setFootballEntityIdState(getScreensaverFootballEntityId());
    setMusicEntityIdState(getScreensaverMusicEntityId());
    setMediaSourceState(getScreensaverMediaSource());
    setPexelsEnabled(getScreensaverPexelsEnabled());
    const onChange = () => {
      setMediaSourceState(getScreensaverMediaSource());
      setPexelsEnabled(getScreensaverPexelsEnabled());
    };
    window.addEventListener("screensaver-setting-changed", onChange);

    let cancelled = false;
    fetch("/api/pexels/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.envConfigured === "boolean") setPexelsEnvConfigured(data.envConfigured);
      })
      .catch(() => undefined);
    fetch("/api/immich/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (typeof data.envKeyConfigured === "boolean") setImmichEnvKeyConfigured(data.envKeyConfigured);
        if (typeof data.envUrlConfigured === "boolean") setImmichEnvUrlConfigured(data.envUrlConfigured);
      })
      .catch(() => undefined);
    fetch("/api/ha/entities")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setEntities(Array.isArray(data) ? data : []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      window.removeEventListener("screensaver-setting-changed", onChange);
    };
  }, [loadDashboard]);

  // --- Sfondo ---
  function backgroundUrl(slot: Slot): string {
    return `/api/customer/background?id=${encodeURIComponent(dashboardId ?? "")}&slot=${slot}`;
  }

  function applyBackground(slot: Slot, url: string | null) {
    if (slot === "light") setPageBackgroundLight(url);
    else if (slot === "dark") setPageBackgroundDark(url);
    else {
      setPageBackground(url);
      setPageBackgroundLight(null);
      setPageBackgroundDark(null);
    }
    window.dispatchEvent(new Event("page-background-changed"));
  }

  function makeUpload(slot: Slot, setBusy: (v: boolean) => void) {
    return async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file || !dashboardId) return;
      setBusy(true);
      try {
        const form = new FormData();
        form.set("file", file);
        const res = await fetch(backgroundUrl(slot), { method: "POST", body: form });
        const json = (await res.json().catch(() => ({}))) as { url?: string };
        if (res.ok && json.url) applyBackground(slot, json.url);
      } finally {
        setBusy(false);
      }
    };
  }

  function makeRemove(slot: Slot) {
    return async () => {
      if (!dashboardId) return;
      const res = await fetch(backgroundUrl(slot), { method: "DELETE" });
      if (res.ok) applyBackground(slot, null);
    };
  }

  async function setSameBackground(same: boolean) {
    if (!dashboardId) return;
    const res = await fetch(`/api/customer/background?id=${encodeURIComponent(dashboardId)}&mode=${same ? "same" : "split"}`, { method: "PUT" });
    if (!res.ok) return;
    const json = (await res.json()) as { background: string | null; backgroundLight: string | null; backgroundDark: string | null };
    setPageBackground(json.background);
    setPageBackgroundLight(json.backgroundLight);
    setPageBackgroundDark(json.backgroundDark);
    window.dispatchEvent(new Event("page-background-changed"));
  }

  // --- Salvaschermo ---
  const changeDelay = (seconds: number) => {
    setDelaySecondsState(seconds);
    setScreensaverDelaySeconds(seconds);
  };
  const { enabled: screensaverEnabled, setEnabled: setScreensaverEnabled } = useScreensaverEnabledToggle(delaySeconds, changeDelay);

  const pexelsReady = isPexelsSourceReady(pexelsEnabled, getScreensaverPexelsApiKey(), pexelsEnvConfigured);
  const immichReady = isImmichSourceReady(
    immich.enabled,
    immich.baseUrl,
    immich.apiKey,
    immichEnvKeyConfigured,
    immichEnvUrlConfigured
  );

  return (
    <AppShell activeTab="/personalizza" contentNoScroll className="settings-page-bg">
      <div className="mx-auto h-full min-h-0 w-full max-w-[712px] overflow-auto pb-10">
        <SettingsScreenTitle>{t("personalize.title")}</SettingsScreenTitle>

        <AppearanceSettings
          part="uiterlijk"
          mode={mode}
          setMode={setMode}
          accent={accent}
          setAccent={setAccent}
          glassDensity={glassDensity}
          setGlassDensity={setGlassDensity}
          cardStyle={cardStyle}
          setCardStyle={setCardStyle}
          language={language}
          setLanguage={setLanguage}
          clock24h={clock24h}
          setClock24h={(value) => {
            setClock24hState(value);
            setScreensaverClock24h(value);
          }}
          editModeAllowed
          setEditModeAllowed={() => undefined}
          uiSoundEnabled={uiSoundEnabled}
          setUiSoundEnabled={setUiSoundEnabled}
          dashboardId={dashboardId}
          pageBackground={pageBackground}
          pageBackgroundLight={pageBackgroundLight}
          pageBackgroundDark={pageBackgroundDark}
          uploadingBg={uploadingBg}
          uploadingBgLight={uploadingBgLight}
          uploadingBgDark={uploadingBgDark}
          onUploadFallback={makeUpload("both", setUploadingBg)}
          onRemoveFallback={makeRemove("both")}
          onUploadLight={makeUpload("light", setUploadingBgLight)}
          onRemoveLight={makeRemove("light")}
          onUploadDark={makeUpload("dark", setUploadingBgDark)}
          onRemoveDark={makeRemove("dark")}
          onSetSameBackground={(same) => void setSameBackground(same)}
        />

        <div className="mb-4 mt-6">
          <SettingsGroup>
            <div className="px-5 py-3">
              <ScreensaverEnableToggle enabled={screensaverEnabled} onChange={setScreensaverEnabled} />
            </div>
          </SettingsGroup>
        </div>

        <ScreensaverSettings
          delaySeconds={delaySeconds}
          onDelayChange={changeDelay}
          background={background}
          onBackgroundChange={(url) => {
            setBackgroundState(url);
            setScreensaverBackgroundImage(url);
          }}
          uploadingBackground={uploadingScreensaverBg}
          onUploadBackground={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setUploadingScreensaverBg(true);
            try {
              const form = new FormData();
              form.append("file", file);
              const res = await fetch("/api/customer/image", { method: "POST", body: form });
              const json = (await res.json().catch(() => ({}))) as { url?: string };
              if (json.url) {
                setBackgroundState(json.url);
                setScreensaverBackgroundImage(json.url);
              }
            } finally {
              setUploadingScreensaverBg(false);
            }
          }}
          clock24h={clock24h}
          onClock24hChange={(value) => {
            setClock24hState(value);
            setScreensaverClock24h(value);
          }}
          clockPosition={clockPosition}
          onClockPositionChange={(position) => {
            setClockPositionState(position);
            setScreensaverClockPosition(position);
          }}
          clockSize={clockSize}
          onClockSizeChange={(size) => {
            setClockSizeState(size);
            setScreensaverClockSize(size);
          }}
          clockWeight={clockWeight}
          onClockWeightChange={(weight) => {
            setClockWeightState(weight);
            setScreensaverClockWeight(weight);
          }}
          clockColor={clockColor}
          onClockColorChange={(color) => {
            setClockColorState(color);
            setScreensaverClockColor(color);
          }}
          weatherEntityId={weatherEntityId}
          onWeatherEntityChange={(value) => {
            setWeatherEntityIdState(value);
            setScreensaverWeatherEntityId(value);
          }}
          footballEntityId={footballEntityId}
          onFootballEntityChange={(value) => {
            setFootballEntityIdState(value);
            setScreensaverFootballEntityId(value);
          }}
          musicEntityId={musicEntityId}
          onMusicEntityChange={(value) => {
            setMusicEntityIdState(value);
            setScreensaverMusicEntityId(value);
          }}
          mediaSource={mediaSource}
          onMediaSourceChange={(source) => {
            setMediaSourceState(source);
            setScreensaverMediaSource(source);
          }}
          pexelsReady={pexelsReady}
          immichReady={immichReady}
          entities={entities}
          onOpenPexels={() => router.push("/settings?sectie=apps&app=pexels")}
          onOpenImmich={() => router.push("/settings?sectie=apps&app=immich")}
        />
      </div>
    </AppShell>
  );
}
