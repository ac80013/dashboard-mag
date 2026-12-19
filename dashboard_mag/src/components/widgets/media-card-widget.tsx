"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Heart,
  List,
  Minus,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Power,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { MediaCardProps } from "./widget-types";
import { cn } from "@/lib/utils";
import { withBasePath } from "@/lib/base-path";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { useMusicAssistantStore } from "@/stores/music-assistant-store";
import { useThemeStore } from "@/stores/theme-store";
import { useTranslation } from "@/hooks/use-translation";
import { callMusicAssistant } from "@/lib/music-assistant";
import { mediaArtworkCacheKey, mediaImageRequestUrl } from "@/lib/media-image";
import { playUiClick } from "@/lib/ui-click";
import {
  clampMediaCardHeight,
  clampMediaCardWidth,
  isMediaCardIdle,
  MEDIA_CARD_DEFAULT_HEIGHT,
  MEDIA_CARD_DEFAULT_WIDTH,
  mediaCardIdleImageSrc,
  resolveMediaCardPlayerName,
} from "@/lib/media-card";

export { MEDIA_CARD_DEFAULT_HEIGHT, MEDIA_CARD_DEFAULT_WIDTH };

/** Bit di `supported_features` dei media_player di Home Assistant. */
const FEATURE_VOLUME_SET = 4;
const FEATURE_VOLUME_MUTE = 8;
const FEATURE_TURN_ON = 128;
const FEATURE_TURN_OFF = 256;
const FEATURE_VOLUME_STEP = 1024;
const FEATURE_SELECT_SOURCE = 2048;

const WAVEFORM_BARS = [6, 11, 8, 16, 10, 18, 7, 14, 9, 17, 8, 12];

function Waveform({ playing }: { playing: boolean }) {
  return (
    <div className="flex h-[22px] items-end gap-[2.5px]" aria-hidden>
      {WAVEFORM_BARS.map((height, index) => (
        <span
          key={index}
          className="w-[2.5px] rounded-full bg-white/95"
          style={{
            height: `${height}px`,
            transformOrigin: "bottom",
            animation: playing ? `media-wave 0.85s ease-in-out ${index * 0.06}s infinite alternate` : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function MediaCardWidget({
  title = "Media",
  entity_id,
  size = "md",
  width,
  height,
  className,
  onMoreClick,
  mediaTitleOverride,
  mediaArtistOverride,
}: MediaCardProps & { className?: string; onMoreClick?: () => void; onExpandedChange?: (expanded: boolean) => void }) {
  const { t } = useTranslation();
  const isDark = useThemeStore((s) => s.resolved) === "dark";
  const entity = useEntityStateStore((s) => s.getState(entity_id));
  const updateEntityState = useEntityStateStore((s) => s.updateEntityState);
  const revertEntityState = useEntityStateStore((s) => s.revertEntityState);
  const requestRefresh = useEntityStateStore((s) => s.requestRefresh);
  const musicAssistant = useMusicAssistantStore();
  const pendingRef = useRef(false);
  const [favorited, setFavorited] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const isPlaying = entity?.state === "playing";
  const attrs = (entity?.attributes ?? {}) as Record<string, unknown>;
  const features = Number(attrs.supported_features ?? 0) || 0;
  const hasFeature = (bit: number) => (features & bit) !== 0;
  const isOff = entity?.state === "off" || entity?.state === "standby";
  const canPower = hasFeature(FEATURE_TURN_ON) || hasFeature(FEATURE_TURN_OFF);
  const canVolume = hasFeature(FEATURE_VOLUME_STEP) || hasFeature(FEATURE_VOLUME_SET);
  const canMute = hasFeature(FEATURE_VOLUME_MUTE);
  const sourceList = Array.isArray(attrs.source_list)
    ? (attrs.source_list as unknown[]).filter((x): x is string => typeof x === "string" && x.length > 0)
    : [];
  const canSource = hasFeature(FEATURE_SELECT_SOURCE) && sourceList.length > 0;
  const currentSource = typeof attrs.source === "string" ? attrs.source : "";
  const isMuted = attrs.is_volume_muted === true;
  const volumeLevel = typeof attrs.volume_level === "number" ? attrs.volume_level : null;
  const showExtras = !isOff && (canVolume || canMute || canSource);
  const entityTitle = (entity?.attributes?.media_title as string) ?? "";
  const entityArtist = (entity?.attributes?.media_artist as string) ?? "";
  const mediaTitle = (mediaTitleOverride?.trim() || entityTitle) || "";
  const mediaArtist = (mediaArtistOverride?.trim() || entityArtist) || "";
  const entityPicture =
    (entity?.attributes?.entity_picture as string | undefined) ??
    (entity?.attributes?.entity_picture_local as string | undefined);
  const mediaContentId = (entity?.attributes?.media_content_id as string | undefined) ?? "";
  const friendlyName = (entity?.attributes?.friendly_name as string | undefined) ?? "";
  const playerName = resolveMediaCardPlayerName({
    title,
    friendlyName,
    entityId: entity_id,
    fallback: t("cardType.media_card"),
  });
  const idle = isMediaCardIdle({ mediaTitle, entityPicture });
  const artworkKey = mediaArtworkCacheKey({
    entityPicture,
    mediaTitle,
    mediaArtist,
    mediaContentId,
  });
  const mediaImageSrc = entityPicture ? mediaImageRequestUrl(entity_id, artworkKey) : null;
  const trackKey = artworkKey || "none";
  const idleBg = withBasePath(mediaCardIdleImageSrc(isDark));
  const cardWidth = clampMediaCardWidth(width);
  const cardHeight = clampMediaCardHeight(height);
  const canFavorite = Boolean(musicAssistant.enabled && musicAssistant.baseUrl && mediaContentId);

  async function callMedia(service: string, serviceData?: Record<string, unknown>) {
    const res = await fetch("/api/ha/call-service", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity_id,
        domain: "media_player",
        service,
        ...(serviceData ? { service_data: serviceData } : {}),
      }),
    });
    if (!res.ok) throw new Error(`call-service failed: ${res.status}`);
  }

  function handlePlayPause() {
    if (!entity_id || pendingRef.current) return;
    playUiClick();
    pendingRef.current = true;
    const previous = entity;
    const nextState = isPlaying ? "paused" : "playing";
    updateEntityState(entity_id, { state: nextState });
    callMedia("media_play_pause")
      .then(() => requestRefresh())
      .catch(() => revertEntityState(entity_id, previous))
      .finally(() => {
        pendingRef.current = false;
      });
  }

  function handleSkip(service: "media_previous_track" | "media_next_track") {
    if (!entity_id || pendingRef.current) return;
    playUiClick();
    pendingRef.current = true;
    callMedia(service)
      .then(() => requestRefresh())
      .finally(() => {
        pendingRef.current = false;
      });
  }

  function handlePower() {
    if (!entity_id || pendingRef.current) return;
    playUiClick();
    pendingRef.current = true;
    callMedia(isOff ? "turn_on" : "turn_off")
      .then(() => requestRefresh())
      .finally(() => {
        pendingRef.current = false;
      });
  }

  function handleVolume(direction: 1 | -1) {
    if (!entity_id) return;
    playUiClick();
    const request = hasFeature(FEATURE_VOLUME_STEP)
      ? callMedia(direction > 0 ? "volume_up" : "volume_down")
      : callMedia("volume_set", {
          volume_level: Math.min(1, Math.max(0, Math.round(((volumeLevel ?? 0.3) + direction * 0.05) * 100) / 100)),
        });
    request.then(() => requestRefresh()).catch(() => undefined);
  }

  function handleMute() {
    if (!entity_id) return;
    playUiClick();
    callMedia("volume_mute", { is_volume_muted: !isMuted })
      .then(() => requestRefresh())
      .catch(() => undefined);
  }

  function handleSource(source: string) {
    if (!entity_id) return;
    playUiClick();
    setSourcesOpen(false);
    callMedia("select_source", { source })
      .then(() => requestRefresh())
      .catch(() => undefined);
  }

  async function handleFavorite() {
    if (!canFavorite || favoriteBusy || favorited) return;
    setFavoriteBusy(true);
    try {
      const data = await callMusicAssistant(
        musicAssistant.baseUrl,
        musicAssistant.token,
        "music/favorites/add_item",
        { item: mediaContentId }
      );
      if (!(data as { error?: string })?.error) setFavorited(true);
    } finally {
      setFavoriteBusy(false);
    }
  }

  return (
    <div
      className={cn(
        "relative flex w-full flex-col overflow-hidden rounded-[1.35rem] bg-[#141414] text-white shadow-[0_18px_50px_rgba(15,23,42,0.28)]",
        size === "sm" && "text-sm",
        size === "lg" && "text-lg",
        className
      )}
      style={{ width: cardWidth, height: cardHeight, minHeight: cardHeight }}
    >
      <div className="absolute inset-0" aria-hidden>
        {mediaImageSrc ? (
          // Dynamic HA/cover URLs; next/image would require a remotePatterns allowlist.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={trackKey}
            src={mediaImageSrc}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={idleBg}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center"
            draggable={false}
          />
        )}
        <div
          className={cn(
            "absolute inset-0",
            idle
              ? "bg-gradient-to-b from-black/55 via-black/25 to-black/70"
              : "bg-gradient-to-b from-black/25 via-black/10 to-black/80"
          )}
        />
      </div>

      <div className="relative flex h-full flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1">
              <p className="min-w-0 flex-1 truncate text-[1.2rem] font-semibold tracking-tight text-white" title={playerName}>
                {playerName}
              </p>
              {canPower ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePower();
                  }}
                  className={cn(
                    "shrink-0 rounded-lg p-1 transition-colors hover:bg-white/10",
                    isOff ? "text-white/70 hover:text-white" : "text-emerald-300 hover:text-emerald-200"
                  )}
                  aria-label={isOff ? t("mediaCard.powerOn") : t("mediaCard.powerOff")}
                  title={isOff ? t("mediaCard.powerOn") : t("mediaCard.powerOff")}
                >
                  <Power className="h-5 w-5" aria-hidden />
                </button>
              ) : null}
              {onMoreClick ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoreClick();
                  }}
                  className="tile-kebab-hit shrink-0 rounded-lg p-1 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label={t("common.options")}
                >
                  <MoreVertical className="h-5 w-5" aria-hidden />
                </button>
              ) : null}
            </div>
            {isOff ? (
              <p className="mt-0.5 truncate text-sm font-medium text-white/65">{t("mediaCard.off")}</p>
            ) : currentSource && canSource ? (
              <p className="mt-0.5 truncate text-sm font-medium text-white/65">{currentSource}</p>
            ) : idle ? (
              <p className="mt-0.5 truncate text-sm font-medium text-white/65">{t("mediaCard.idle")}</p>
            ) : null}
          </div>
          {!idle ? <Waveform playing={isPlaying} /> : null}
        </div>

        {!idle ? (
          <div className="mt-auto space-y-3 pt-4">
            <div className="min-w-0">
              {mediaArtist ? (
                <p className="truncate text-sm font-medium text-white/75">{mediaArtist}</p>
              ) : null}
              <p className="truncate text-[1.35rem] font-semibold leading-tight tracking-tight">
                {mediaTitle || t("mediaCard.idle")}
              </p>
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1" aria-hidden />
        )}

        {showExtras ? (
          <div className="mt-2 flex items-center gap-1 rounded-full bg-black/45 px-2 py-1 backdrop-blur-md">
            {canVolume ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleVolume(-1);
                }}
                className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
                aria-label={t("mediaCard.volumeDown")}
              >
                <Minus className="h-4 w-4" />
              </button>
            ) : null}
            {canMute ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleMute();
                }}
                className={cn(
                  "rounded-full p-1.5 hover:bg-white/10 hover:text-white",
                  isMuted ? "text-amber-300" : "text-white/80"
                )}
                aria-label={t("mediaCard.mute")}
                aria-pressed={isMuted}
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            ) : null}
            {canVolume ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleVolume(1);
                }}
                className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
                aria-label={t("mediaCard.volumeUp")}
              >
                <Plus className="h-4 w-4" />
              </button>
            ) : null}
            <span className="flex-1" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSkip("media_previous_track");
              }}
              className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label={t("mediaCard.channelDown")}
              title={t("mediaCard.channelDown")}
            >
              <ChevronDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSkip("media_next_track");
              }}
              className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label={t("mediaCard.channelUp")}
              title={t("mediaCard.channelUp")}
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            {canSource ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSourcesOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
                aria-label={t("mediaCard.sources")}
              >
                <List className="h-4 w-4" />
                {t("mediaCard.sources")}
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-2 flex items-center gap-1 rounded-full bg-black/45 px-2 py-1.5 backdrop-blur-md">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSkip("media_previous_track");
            }}
            disabled={!entity_id}
            className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40"
            aria-label={t("music.previous")}
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isOff && canPower) handlePower();
              else handlePlayPause();
            }}
            disabled={!entity_id}
            className="mx-auto inline-flex min-w-[7.5rem] flex-1 items-center justify-center gap-2 rounded-full bg-white/22 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md hover:bg-white/28 disabled:opacity-40"
            aria-label={isOff && canPower ? t("mediaCard.powerOn") : isPlaying ? t("mediaCard.pause") : t("mediaCard.play")}
          >
            {isOff && canPower ? (
              <Power className="h-4 w-4" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {isOff && canPower ? t("mediaCard.powerOn") : isPlaying ? t("mediaCard.pause") : t("mediaCard.play")}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSkip("media_next_track");
            }}
            disabled={!entity_id}
            className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40"
            aria-label={t("music.next")}
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleFavorite();
            }}
            disabled={!canFavorite || favoriteBusy}
            className={cn(
              "rounded-full p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white",
              (!canFavorite || favoriteBusy) && "opacity-50"
            )}
            aria-label={t("music.addToFavorites")}
            aria-pressed={favorited}
          >
            <Heart className={cn("h-5 w-5", favorited && "fill-current")} aria-hidden />
          </button>
        </div>
      </div>
      {sourcesOpen ? (
        <div
          className="absolute inset-0 z-20 flex flex-col bg-black/85 p-4 backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-base font-semibold text-white">{t("mediaCard.sources")}</p>
            <button
              type="button"
              onClick={() => setSourcesOpen(false)}
              className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label={t("music.close")}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {sourceList.map((source) => (
              <button
                key={source}
                type="button"
                onClick={() => handleSource(source)}
                className={cn(
                  "w-full truncate rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-white/15",
                  source === currentSource ? "bg-white/20 text-white" : "text-white/85"
                )}
              >
                {source}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
