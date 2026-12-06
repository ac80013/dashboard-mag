"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AirVent, Battery, House, RotateCw, Sun, UtilityPole } from "lucide-react";
import { useRouter } from "next/navigation";
import { HousePlanView } from "@/components/energy/overview/house-plan-view";
import { useHousePlan } from "@/components/energy/overview/use-house-plan";
import { callHouseLight } from "@/components/energy/overview/house-light-call";
import type { PlanRoom } from "@/lib/house-plan";
import { HouseLabel } from "@/components/energy/overview/house-labels";
import { HouseLightHotspots } from "@/components/energy/overview/house-light-hotspots";
import { HouseLightNotice } from "@/components/energy/overview/house-light-notice";
import { HouseLightSheet } from "@/components/energy/overview/house-light-sheet";
import { HouseLightTint } from "@/components/energy/overview/house-light-tint";
import { NowHeroLayers, type HouseLineSpec } from "@/components/energy/overview/now-hero-layers";
import { useHouseTurn } from "@/components/energy/overview/use-house-turn";
import { FOCUS_RING_BRAND } from "@/components/layout/tile-menu";
import { useMotionFlags } from "@/hooks/use-energy-motion-flags";
import { useTranslation } from "@/hooks/use-translation";
import { formatKwh } from "@/lib/energy-story/format";
import { heroOfflineState } from "@/lib/energy-story/offline";
import { type OverviewOrientation } from "@/lib/energy-house-anchors";
import {
  fallbackEnergyStage,
  flowRunsTowardHouse,
  houseAriaName,
  labelAccent,
  labelAnchor,
  labelFlowEnabled,
  labelPosition,
  type EnergyStage,
  type HouseLabelKind,
} from "@/lib/energy-house-labels";
import {
  batteryPowerNow,
  gridPowerNow,
  housePowerNow,
  solarPowerNow,
  type LiveSamples,
  type ManualLiveEntities,
} from "@/lib/energy-live";
import {
  activeHouseLights,
  batteryIsLinked,
  dayNightPair,
  consumptionIsLinked,
  formatLivePower,
  formatSoc,
  gridExportIsLinked,
  gridImportIsLinked,
  houseAssetPath,
  houseLightZoneNameKey,
  houseLightZonesForSide,
  type HouseLightZoneId,
  houseVariant,
  nowSentenceKey,
  overviewIsLinked,
  shouldAnimate,
  solarIsLinked,
  solarPillOn,
  splitLivePower,
  stepHeroGates,
  stepPowerFlowing,
  type HeroGates,
  type HouseSide,
  type HouseVariantId,
} from "@/lib/energy-now";
import type { EnergyModel } from "@/lib/energy-prefs";
import { cn } from "@/lib/utils";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useEnergyStore } from "@/stores/energy-store";
import { FALLBACK_TIME_ZONE } from "@/lib/local-date";
import { useThemeStore } from "@/stores/theme-store";

function fill(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(vars)) {
    out = out.split(`{${key}}`).join(value);
  }
  return out;
}

function lightSpeechKey(spoken: "on" | "off"): string {
  switch (spoken) {
    case "on":
      return "energy.house.lightOn";
    case "off":
      return "energy.house.lightOff";
    default: {
      const neverSpoken: never = spoken;
      return neverSpoken;
    }
  }
}

function asModel(value: unknown): EnergyModel | null {
  if (!value || typeof value !== "object") return null;
  const model = value as EnergyModel;
  if (model.source !== "prefs" && model.source !== "manual") return null;
  if (!Array.isArray(model.energySources)) return null;
  return model;
}

function sampleFromState(
  states: Record<string, { state: string; attributes?: Record<string, unknown> } | undefined>,
  id: string
): { value: number; unit?: string | null } | undefined {
  if (!id) return undefined;
  const entity = states[id];
  if (!entity) return undefined;
  const value = Number(entity.state);
  if (!Number.isFinite(value)) return undefined;
  const unit = entity.attributes?.unit_of_measurement;
  return { value, unit: typeof unit === "string" ? unit : null };
}

function batteryStatSoc(model: EnergyModel | null): string {
  if (!model) return "";
  for (const source of model.energySources) {
    if (source.type === "battery" && source.statSoc) return source.statSoc;
  }
  return "";
}

function splitKwh(text: string): { value: string; unit: string } {
  const splitAt = text.lastIndexOf(" ");
  if (splitAt < 0) return { value: text, unit: "" };
  return { value: text.slice(0, splitAt), unit: text.slice(splitAt + 1) };
}

export function NowHero({
  orientation,
  stage,
  onOpenLabel,
  labelOpens,
  labelSheetOpen = false,
  airconKwh = null,
}: {
  orientation: OverviewOrientation;
  stage?: EnergyStage | null;
  onOpenLabel?: (kind: HouseLabelKind, source: HTMLElement) => void;
  labelOpens?: (kind: HouseLabelKind) => boolean;
  /** The story sheet is open. Window targets stay inert and the turn timer holds. */
  labelSheetOpen?: boolean;
  airconKwh?: number | null;
}) {
  const { t, language } = useTranslation();
  const locale = "en";
  const theme = useThemeStore((state) => state.resolved);
  const entities = useEnergyStore((state) => state.entities);
  const lighting = useEnergyStore((state) => state.lighting);
  const gridPowerInverted = useEnergyStore((state) => state.gridPowerInverted);
  const states = useEntityStateStore((state) => state.states);
  const haError = useEntityStateStore((state) => state.error);
  const updatedAt = useEntityStateStore((state) => state.updatedAt);
  const [model, setModel] = useState<EnergyModel | null>(null);
  const [prefsStatus, setPrefsStatus] = useState<"loading" | "ready" | "error">("loading");
  const frameRef = useRef<HTMLDivElement | null>(null);
  const lightReturnFocus = useRef<HTMLElement | null>(null);
  const lightFlushRef = useRef<(() => void) | null>(null);
  const tintFastTimer = useRef<number | null>(null);
  const [lightSheet, setLightSheet] = useState<HouseLightZoneId | null>(null);
  const [lightNotice, setLightNotice] = useState<string | null>(null);
  const [tintFast, setTintFast] = useState(false);
  const gatesRef = useRef<HeroGates>({ solar: false, grid: false, battery: false });
  const flowRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/ha/energy/prefs", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("prefs");
        return response.json() as Promise<unknown>;
      })
      .then((body) => {
        if (cancelled) return;
        setModel(asModel(body));
        setPrefsStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setModel(null);
        setPrefsStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const manual = useMemo<ManualLiveEntities>(
    () => ({
      gridPowerEntityId: entities.gridPowerEntityId,
      gridImportPowerEntityId: entities.gridImportPowerEntityId,
      gridExportPowerEntityId: entities.gridExportPowerEntityId,
      gridPowerInverted,
      consumptionEntityId: entities.consumptionEntityId,
      solarPowerEntityId: entities.solarPowerEntityId,
      batteryPowerEntityId: entities.batteryPowerEntityId,
    }),
    [entities, gridPowerInverted]
  );

  const samples = useMemo<LiveSamples>(() => {
    const ids = [
      manual.gridPowerEntityId,
      manual.gridImportPowerEntityId,
      manual.gridExportPowerEntityId,
      manual.consumptionEntityId,
      manual.solarPowerEntityId,
      manual.batteryPowerEntityId,
      batteryStatSoc(model),
      entities.batterySocEntityId,
    ];
    const next: Record<string, { value: number; unit?: string | null }> = {};
    for (const source of model?.energySources ?? []) {
      if (source.type === "solar" && source.statRate) ids.push(source.statRate);
      if (source.type === "grid") {
        if (source.statRate) ids.push(source.statRate);
        if (source.powerConfig?.statRate) ids.push(source.powerConfig.statRate);
        if (source.powerConfig?.statRateInverted) ids.push(source.powerConfig.statRateInverted);
        if (source.powerConfig?.statRateFrom) ids.push(source.powerConfig.statRateFrom);
        if (source.powerConfig?.statRateTo) ids.push(source.powerConfig.statRateTo);
      }
      if (source.type === "battery") {
        if (source.statRate) ids.push(source.statRate);
        if (source.powerConfig?.statRate) ids.push(source.powerConfig.statRate);
        if (source.powerConfig?.statRateInverted) ids.push(source.powerConfig.statRateInverted);
        if (source.powerConfig?.statRateFrom) ids.push(source.powerConfig.statRateFrom);
        if (source.powerConfig?.statRateTo) ids.push(source.powerConfig.statRateTo);
      }
    }
    for (const id of ids) {
      const value = sampleFromState(states, id);
      if (value) next[id] = value;
    }
    return next;
  }, [entities.batterySocEntityId, manual, model, states]);

  const solarKw = solarPowerNow({ model, manual, samples });
  const gridKw = gridPowerNow({ model, manual, samples });
  const batteryPower = batteryPowerNow({ model, manual, samples });
  const houseKw = housePowerNow({ model, manual, samples });

  const solarLinked = solarIsLinked(model, manual.solarPowerEntityId, entities.solarYieldTodayEntityId);
  const batteryLinked = batteryIsLinked(model, entities.batterySocEntityId, manual.batteryPowerEntityId);
  const importLinked = gridImportIsLinked(model, manual.gridPowerEntityId, manual.gridImportPowerEntityId);
  const exportLinked = gridExportIsLinked(model, manual.gridPowerEntityId, manual.gridExportPowerEntityId);
  const gridLinked = importLinked || exportLinked;
  const consumptionLinked = consumptionIsLinked(entities.consumptionEntityId);
  const linked = overviewIsLinked({
    solar: solarLinked,
    battery: batteryLinked,
    grid: gridLinked,
    consumption: consumptionLinked,
  });
  const linksKnown = prefsStatus !== "loading" || solarLinked || batteryLinked;
  const sun = states["sun.sun"]?.state;
  const night = sun === "below_horizon";
  // Finché non sono arrivati gli stati da Home Assistant non si sa se è giorno o notte:
  // si aspetta, invece di mostrare prima la casa di giorno e poi cambiarla. Se Home Assistant
  // non risponde si procede comunque dopo 2,5 secondi.
  const [waitedForStates, setWaitedForStates] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedForStates(true), 2500);
    return () => clearTimeout(timer);
  }, []);
  const statesKnown = updatedAt != null || waitedForStates;
  const variant: HouseVariantId | null = linksKnown && statesKnown
    ? houseVariant({
        theme: theme === "dark" ? "dark" : "light",
        sunAboveHorizon: !night,
        solarLinked,
        batteryLinked,
      })
    : null;

  const socId = batteryStatSoc(model) || entities.batterySocEntityId;
  const socRaw = Number(states[socId]?.state);
  const soc = Number.isFinite(socRaw) ? socRaw : null;
  const knownPower = (value: number | null) => (value == null || !Number.isFinite(value) ? null : formatLivePower(value, locale));

  const gates = stepHeroGates(gatesRef.current, { solarKw, gridKw, batteryKw: batteryPower });
  gatesRef.current = gates;

  const hasMeasurement = [solarKw, gridKw, batteryPower, houseKw].some((value) => value != null && Number.isFinite(value));
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TIME_ZONE;
  const presence = heroOfflineState({
    haReachable: haError == null,
    prefsReady: prefsStatus !== "loading",
    linked,
    hasMeasurement,
    houseKw,
    lastAt: updatedAt == null ? null : new Date(updatedAt),
    timeZone,
  });
  const sentenceKey = presence.offline
    ? null
    : nowSentenceKey({
        linked,
        night,
        solarOn: gates.solar,
        batteryOn: gates.battery,
        gridOn: gates.grid,
        solarKw,
        batteryKw: batteryPower,
        gridKw,
        houseKw,
        consumptionOnly: consumptionLinked && !solarLinked && !batteryLinked && !gridLinked,
      });
  const sentenceKw =
    sentenceKey === "energy.overview.now.sentenceBatteryOut"
      ? knownPower(batteryPower)
      : sentenceKey === "energy.overview.now.sentenceImport"
        ? knownPower(gridKw != null && gridKw > 0 ? gridKw : null)
        : sentenceKey === "energy.overview.now.sentenceHouse"
          ? knownPower(houseKw)
          : null;
  const sentence = presence.offline
    ? presence.time
      ? fill(t("energy.story.offlineSentence"), { time: presence.time })
      : t("energy.story.offlineSentenceBare")
    : sentenceKey
      ? fill(t(sentenceKey), {
          kw: sentenceKw ?? "",
          power: sentenceKw ?? "",
          solar: knownPower(solarKw) ?? "",
          house: knownPower(houseKw) ?? "",
        })
      : "";

  const flowing = presence.offline ? false : stepPowerFlowing(flowRef.current, [solarKw, gridKw, batteryPower, houseKw]);
  flowRef.current = presence.offline ? flowRef.current : flowing;
  const motion = useMotionFlags(frameRef);
  const turn = useHouseTurn(frameRef, motion, {
    hold: labelSheetOpen || lightSheet != null,
    onBeforeSnap: () => {
      lightFlushRef.current?.();
      setLightSheet(null);
    },
  });

  useEffect(() => {
    if (labelSheetOpen) setLightSheet(null);
  }, [labelSheetOpen]);

  useEffect(
    () => () => {
      if (tintFastTimer.current) window.clearTimeout(tintFastTimer.current);
    },
    []
  );

  function markTintFast() {
    setTintFast(true);
    if (tintFastTimer.current) window.clearTimeout(tintFastTimer.current);
    tintFastTimer.current = window.setTimeout(() => setTintFast(false), 400);
  }

  function openLight(id: HouseLightZoneId, source: HTMLElement) {
    if (labelSheetOpen) return;
    lightReturnFocus.current = source;
    setLightSheet(id);
  }
  const side: HouseSide = turn.side;
  const animate = presence.offline ? false : shouldAnimate({ ...motion, flowing });

  useEffect(() => {
    if (!variant) return;
    const otherSide: HouseSide = side === "front" ? "back" : "front";
    const urls = [houseAssetPath(variant, "avif", otherSide)];
    const pair = dayNightPair(variant);
    if (pair) urls.push(houseAssetPath(pair, "avif", side));
    const preload = () => {
      for (const src of urls) {
        const image = new Image();
        image.src = src;
      }
    };
    if (typeof window.requestIdleCallback !== "function") {
      preload();
      return;
    }
    const id = window.requestIdleCallback(preload);
    return () => window.cancelIdleCallback(id);
  }, [side, variant]);
  const houseLights = activeHouseLights(lighting, states);
  const visibleLights = houseLightZonesForSide(side)
    .map((id) => houseLights.find((zone) => zone.id === id))
    .filter((zone) => zone != null);
  const houseLightStatus =
    variant == null
      ? ""
      : visibleLights
          .map((zone) =>
            fill(t(lightSpeechKey(zone.spoken)), {
              zone: t(houseLightZoneNameKey(zone.id)),
            })
          )
          .join(". ");
  const houseLightStatusText = houseLightStatus ? `${houseLightStatus}.` : "";
  // L'immagine della casa compare con una dissolvenza quando è pronta; luci ed etichette solo dopo.
  const [houseLoaded, setHouseLoaded] = useState(false);
  const houseImgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    setHouseLoaded(false);
    const img = houseImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) setHouseLoaded(true);
  }, [variant]);
  const dark = theme === "dark";
  const frame = stage ?? fallbackEnergyStage(orientation);
  // Piantina 3D delle stanze (al posto della villa, se attivata).
  const router = useRouter();
  // La piantina si modifica solo da Impostazioni → Energia: qui è solo in lettura.
  const { plan: housePlan } = useHousePlan();
  const planMode = Boolean(housePlan?.enabled);
  const PLAN_LABEL_POS: Record<HouseLabelKind, { left: number; top: number }> = {
    solar: { left: 0, top: 0 },
    house: { left: 21, top: 0 },
    grid: { left: 42, top: 0 },
    battery: { left: 63, top: 0 },
    aircon: { left: 80, top: 0 },
  };
  const labelPos = (kind: HouseLabelKind, o: OverviewOrientation, sd: HouseSide) =>
    planMode ? PLAN_LABEL_POS[kind] : labelPosition(kind, o, sd);
  function openPlanRoom(room: PlanRoom) {
    if (room.link) {
      router.push(`/rooms/${encodeURIComponent(room.link)}`);
      return;
    }
    if (room.lights.length === 0) return;
    const store = useEntityStateStore.getState();
    const anyOn = room.lights.some((id) => store.states[id]?.state === "on");
    const next = anyOn ? "off" : "on";
    for (const id of room.lights) {
      const previous = store.states[id];
      // Aggiorno subito lo stato (come nelle luci della villa), cosi' il tocco successivo spegne davvero.
      store.updateEntityState(id, { state: next });
      void callHouseLight(id, next === "on" ? "turn_on" : "turn_off").catch(() => {
        useEntityStateStore.getState().revertEntityState(id, previous);
      });
    }
  }
  const powerText = (value: number | null) => (value == null ? null : formatLivePower(Math.abs(value), locale));
  const shownPower = (value: number | null) => {
    if (value == null || !Number.isFinite(value)) return null;
    if (presence.offline && value === 0) return null;
    return splitLivePower(Math.abs(value), locale);
  };
  const solarVisible = solarLinked && solarPillOn({ night, solarKw, gate: gates.solar });
  const solarParts = solarVisible ? shownPower(solarKw) : null;
  const housePartsShown = consumptionLinked ? shownPower(houseKw) : null;
  const gridParts = gridLinked ? shownPower(gridKw) : null;
  const socText = soc == null ? "" : formatSoc(soc, locale).replace("%", "");
  const flowInput = {
    animate,
    solarOn: gates.solar,
    gridOn: gates.grid,
    batteryOn: gates.battery,
    houseKw,
  };
  const directionInput = { gridKw, batteryKw: batteryPower };
  const charging = gates.battery && (batteryPower ?? 0) < 0;
  const supplying = gates.battery && (batteryPower ?? 0) > 0;
  const batteryStatus =
    presence.offline && !charging && !supplying
      ? t("energy.overview.now.offlineBattery")
      : charging
        ? fill(t("energy.overview.now.batteryCharge"), { kw: powerText(batteryPower) ?? "" })
        : supplying
          ? fill(t("energy.overview.now.batterySupply"), { kw: powerText(batteryPower) ?? "" })
          : t("energy.overview.now.batteryIdle");
  const linesShown = turn.overlays === "in";
  const airconShown = side === "back" && airconKwh != null && Number.isFinite(airconKwh);
  const airconParts = airconShown && airconKwh != null ? splitKwh(formatKwh(airconKwh, locale)) : null;
  const labelSig = [
    `solar:${solarParts?.value ?? ""}`,
    `house:${housePartsShown?.value ?? ""}`,
    `grid:${gridParts?.value ?? ""}:${gridKw ?? ""}`,
    `battery:${socText}:${batteryPower ?? ""}:${gates.battery ? 1 : 0}`,
    `flow:${animate ? 1 : 0}:${dark ? 1 : 0}:${orientation}:${side}:${airconParts?.value ?? ""}`,
  ].join("|");
  const specs: HouseLineSpec[] = [];
  if (solarParts) {
    specs.push({
      kind: "solar",
      accent: labelAccent("solar", dark),
      anchor: labelAnchor("solar", orientation, side),
      towardHouse: flowRunsTowardHouse("solar", directionInput),
      flow: side === "back" && linesShown && labelFlowEnabled("solar", flowInput),
      ridge: side === "front",
    });
  }
  if (housePartsShown) {
    specs.push({
      kind: "house",
      accent: labelAccent("house", dark),
      anchor: labelAnchor("house", orientation, side),
      towardHouse: true,
      flow: linesShown && labelFlowEnabled("house", flowInput),
    });
  }
  if (gridParts) {
    specs.push({
      kind: "grid",
      accent: labelAccent("grid", dark),
      anchor: labelAnchor("grid", orientation, side),
      towardHouse: flowRunsTowardHouse("grid", directionInput),
      flow: linesShown && labelFlowEnabled("grid", flowInput),
    });
  }
  if (batteryLinked && soc != null) {
    specs.push({
      kind: "battery",
      accent: labelAccent("battery", dark),
      anchor: labelAnchor("battery", orientation, side),
      towardHouse: flowRunsTowardHouse("battery", directionInput),
      flow: linesShown && labelFlowEnabled("battery", flowInput),
    });
  }
  if (airconParts) {
    specs.push({
      kind: "aircon",
      accent: labelAccent("aircon", dark),
      anchor: labelAnchor("aircon", orientation, side),
      towardHouse: true,
      flow: false,
    });
  }
  const interactive = (kind: HouseLabelKind) => Boolean(labelOpens?.(kind));

  return (
    <div
      className="contents"
      data-now-hero={variant ?? "pending"}
      data-now-side={side}
      data-now-offline={presence.offline ? "1" : "0"}
      data-orientation={orientation}
    >
      <p
        data-now-head
        className="absolute z-10 flex h-6 items-center gap-2 text-[15px] font-semibold text-[#374151] dark:text-[#d1d5db]"
        style={{ top: frame.kickerTop, left: frame.padLeft }}
      >
        {presence.offline ? (
          <span>
            {presence.time
              ? fill(t("energy.story.offlineBadge"), { time: presence.time })
              : t("energy.story.offlineOnly")}
          </span>
        ) : (
          <span>{t("energy.overview.now.kicker")}</span>
        )}
        <span
          data-now-live={presence.badge}
          className={cn(
            "inline-block h-2 w-2 rounded-full",
            presence.offline
              ? "bg-[#6B7280] shadow-[0_0_0_4px_rgba(107,114,128,0.18)] dark:bg-[#9CA3AF] dark:shadow-[0_0_0_4px_rgba(156,163,175,0.18)]"
              : "bg-[#047857] shadow-[0_0_0_4px_rgba(4,120,87,0.25)]"
          )}
          aria-hidden
        />
        {presence.offline ? null : (
          <span className="text-sm font-semibold text-[#047857] dark:text-[#6EE7B7]">
            {t("energy.overview.now.live")}
          </span>
        )}
      </p>
      <div
        data-now-housebox
        data-house-width={frame.houseWidth}
        data-house-height={frame.houseHeight}
        className="absolute"
        style={{
          top: frame.houseTop,
          left: frame.houseLeft,
          width: frame.houseWidth,
          height: frame.houseHeight,
          perspective: "1600px",
        }}
      >
        <div
          ref={frameRef}
          data-now-frame
          data-now-overlays={turn.overlays}
          data-now-motion={motion.reducedMotion ? "reduce" : "full"}
          className="relative h-full w-full"
          style={turn.frameStyle}
        >
          {planMode && housePlan ? (
            <div data-house-plan-box data-plan-scale={housePlan.scale} className="absolute inset-x-0 bottom-0" style={{ top: "9%" }}>
              <HousePlanView plan={housePlan} dark={dark} onOpenRoom={openPlanRoom} />
            </div>
          ) : null}
          {variant && !planMode ? (
            <picture>
              <source type="image/avif" srcSet={houseAssetPath(variant, "avif", side)} />
              <img
                ref={houseImgRef}
                src={houseAssetPath(variant, "webp", side)}
                width={960}
                height={727}
                alt=""
                decoding="async"
                onLoad={() => setHouseLoaded(true)}
                onError={() => setHouseLoaded(true)}
                className="h-full w-full object-contain transition-opacity duration-500"
                style={{ opacity: houseLoaded ? 1 : 0 }}
              />
            </picture>
          ) : null}
          {variant && houseLoaded && !planMode ? (
            <HouseLightTint
              theme={dark ? "dark" : "light"}
              reducedMotion={motion.reducedMotion}
              zones={houseLights}
              side={side}
              fast={tintFast}
            />
          ) : null}
          {houseLightStatusText ? (
            <p className="pointer-events-none sr-only" data-house-light-status="">
              {houseLightStatusText}
            </p>
          ) : null}
          {variant && houseLoaded && !planMode ? <NowHeroLayers specs={specs} sig={labelSig} /> : null}
          {solarParts ? (
            <HouseLabel
              kind="solar"
              value={solarParts.value}
              unit={solarParts.unit}
              accent={labelAccent("solar", dark)}
              left={labelPos("solar", orientation, side).left}
              top={labelPos("solar", orientation, side).top}
              ariaLabel={`${t("energy.story.sun")}, ${powerText(solarKw) ?? ""}, ${t("energy.overview.now.solarRoof")}`}
              interactive={interactive("solar")}
              offline={presence.offline}
              active
              icon={<Sun className="h-4 w-4" aria-hidden />}
              onOpen={(source) => onOpenLabel?.("solar", source)}
            />
          ) : null}
          {housePartsShown ? (
            <HouseLabel
              kind="house"
              value={housePartsShown.value}
              unit={housePartsShown.unit}
              accent={labelAccent("house", dark)}
              left={labelPos("house", orientation, side).left}
              top={labelPos("house", orientation, side).top}
              ariaLabel={`${houseAriaName(locale)}, ${powerText(houseKw) ?? ""}, ${t("energy.overview.now.house")}`}
              interactive={interactive("house")}
              offline={presence.offline}
              active={labelFlowEnabled("house", flowInput)}
              icon={<House className="h-4 w-4" aria-hidden />}
              onOpen={(source) => onOpenLabel?.("house", source)}
            />
          ) : null}
          {gridParts ? (
            <HouseLabel
              kind="grid"
              value={gridParts.value}
              unit={gridParts.unit}
              accent={labelAccent("grid", dark)}
              left={labelPos("grid", orientation, side).left}
              top={labelPos("grid", orientation, side).top}
              ariaLabel={`${t("energy.story.gridLabel")}, ${powerText(gridKw) ?? ""}, ${(gridKw ?? 0) < 0 ? t("energy.overview.now.gridBack") : t("energy.overview.now.gridFrom")}`}
              interactive={interactive("grid")}
              offline={presence.offline}
              active={gates.grid}
              icon={<UtilityPole className="h-4 w-4" aria-hidden />}
              onOpen={(source) => onOpenLabel?.("grid", source)}
            />
          ) : null}
          {batteryLinked && soc != null ? (
            <HouseLabel
              kind="battery"
              value={socText}
              unit="%"
              accent={labelAccent("battery", dark)}
              left={labelPos("battery", orientation, side).left}
              top={labelPos("battery", orientation, side).top}
              ariaLabel={`${t("energy.story.battery")}, ${formatSoc(soc, locale)}, ${batteryStatus}`}
              interactive={interactive("battery")}
              offline={presence.offline}
              active={gates.battery}
              icon={<Battery className="h-4 w-4" aria-hidden />}
              onOpen={(source) => onOpenLabel?.("battery", source)}
            />
          ) : null}
          {airconParts ? (
            <HouseLabel
              kind="aircon"
              value={airconParts.value}
              unit={airconParts.unit}
              accent={labelAccent("aircon", dark)}
              left={labelPos("aircon", orientation, side).left}
              top={labelPos("aircon", orientation, side).top}
              ariaLabel={`${t("energy.story.aircon")}, ${formatKwh(airconKwh ?? 0, locale)}, ${t("energy.overview.now.airconToday")}`}
              interactive={interactive("aircon")}
              offline={presence.offline}
              active={false}
              icon={<AirVent className="h-4 w-4" aria-hidden />}
              onOpen={(source) => onOpenLabel?.("aircon", source)}
            />
          ) : null}
          {variant && !planMode && turn.overlays === "in" ? (
            <HouseLightHotspots
              side={side}
              frameWidth={frame.houseWidth}
              frameHeight={frame.houseHeight}
              lighting={lighting}
              reducedMotion={motion.reducedMotion}
              dark={dark}
              busy={turn.busy}
              inert={labelSheetOpen || lightSheet != null}
              onOpen={openLight}
              onNotice={setLightNotice}
              onUserAction={markTintFast}
            />
          ) : null}
        </div>
        {variant && !planMode ? (
          <button
            ref={turn.buttonRef}
            type="button"
            data-now-turn
            aria-disabled={turn.busy || undefined}
            aria-label={side === "front" ? t("energy.overview.house.turnToBack") : t("energy.overview.house.turnToFront")}
            onClick={() => {
              if (turn.busyRef.current) return;
              turn.activate();
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
              event.preventDefault();
              if (turn.busyRef.current) return;
              turn.activate();
            }}
            className={`energy-house-glass absolute bottom-0 right-0 z-[8] inline-flex h-11 min-w-11 items-center gap-2 rounded-full border-[2px] border-[rgba(17,24,39,0.66)] bg-[rgba(255,255,255,0.62)] px-[11px] text-[15px] font-semibold text-[#111827] outline-none dark:border-[rgba(255,255,255,0.52)] dark:bg-[rgba(40,32,54,0.62)] dark:text-[#f3f4f6] ${FOCUS_RING_BRAND}`}
          >
            <RotateCw className="h-5 w-5 shrink-0 text-[#4700B5] dark:text-[#8357be]" aria-hidden />
            {side === "front" ? t("energy.overview.house.back") : t("energy.overview.house.front")}
          </button>
        ) : null}
      </div>
      <p
        data-now-sentence
        className="absolute truncate text-center text-[16px] leading-[22px] text-[#374151] dark:text-[#d1d5db]"
        style={{ top: frame.sentenceTop, left: frame.padLeft, width: frame.columnWidth, height: 22 }}
      >
        {sentence}
      </p>
      {lightNotice && !lightSheet ? (
        <HouseLightNotice message={lightNotice} placement="viewport" onDone={() => setLightNotice(null)} />
      ) : null}
      {lightSheet ? (
        <HouseLightSheet
          zoneId={lightSheet}
          orientation={orientation}
          reducedMotion={motion.reducedMotion}
          returnFocus={lightReturnFocus}
          notice={lightNotice}
          flushRef={lightFlushRef}
          onClose={() => setLightSheet(null)}
          onNotice={setLightNotice}
          onNoticeDone={() => setLightNotice(null)}
          onUserAction={markTintFast}
        />
      ) : null}
    </div>
  );
}

