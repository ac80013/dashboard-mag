"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SettingsAlert,
  SettingsField,
  SettingsGroup,
  SettingsSelect,
  SettingsToggle,
} from "@/components/settings/settings-panel";
import { useTranslation } from "@/hooks/use-translation";
import {
  findHass,
  guessThisDevice,
  listSpeakers,
  listVoices,
  openedInsideHa,
  type HaSpeaker,
  type HaVoice,
} from "@/lib/voice-ha";
import { kodiDeviceKind, kodiDeviceUid, type VoiceFollowUp } from "@/lib/kodi";
import { browserMicAvailable, usesNativeAssist } from "@/lib/native-assist";
import { levelToUnit, readVoiceLevel } from "@/lib/voice-level";
import { KODI_WAKE_WORD_ID, WAKE_WORD_IDS, WAKE_WORD_MODELS } from "@/lib/wake-word";
import {
  currentWakeWord,
  hydrateVoiceSatelliteStore,
  useVoiceSatelliteStore,
  usesKodi,
  type VoiceGain,
} from "@/stores/voice-satellite-store";

type PipelineList = {
  pipelines: { id: string; name: string; language?: string }[];
  preferred_pipeline: string | null;
};

/** Dice a KODI cosa cambia per questo dispositivo: stanza, cassa, voce. Se non è ancora un satellite lo diventa. */
async function tellKodi(change: { area_id?: string; cassa?: string; voce?: string }): Promise<void> {
  const hass = findHass();
  if (!hass) throw new Error("nohass");
  await hass.callWS({ type: "kodi_voice/satellite/imposta", uid: kodiDeviceUid(), tipo: kodiDeviceKind(), ...change });
}

export function VoiceSatelliteSettings() {
  const { t } = useTranslation();
  const enabled = useVoiceSatelliteStore((s) => s.enabled);
  const wakeWordEnabled = useVoiceSatelliteStore((s) => s.wakeWordEnabled);
  const wakeWord = useVoiceSatelliteStore(currentWakeWord);
  const wakeWordStatus = useVoiceSatelliteStore((s) => s.wakeWordStatus);
  const wakeWordError = useVoiceSatelliteStore((s) => s.wakeWordError);
  const haWakeWordName = useVoiceSatelliteStore((s) => s.haWakeWordName);
  const kodi = useVoiceSatelliteStore((s) => s.kodi);
  const viaKodi = useVoiceSatelliteStore(usesKodi);
  const device = useVoiceSatelliteStore((s) => s.kodiDevice);
  const elsewhere = useVoiceSatelliteStore((s) => s.kodiElsewhere);
  const setEnabled = useVoiceSatelliteStore((s) => s.setEnabled);
  const setWakeWordEnabled = useVoiceSatelliteStore((s) => s.setWakeWordEnabled);
  const setWakeWordId = useVoiceSatelliteStore((s) => s.setWakeWordId);
  const [mic, setMic] = useState<"browser" | "app" | "none">("browser");

  useEffect(() => {
    hydrateVoiceSatelliteStore();
    if (!openedInsideHa()) useVoiceSatelliteStore.setState({ kodi: "absent" });
    setMic(browserMicAvailable() ? "browser" : usesNativeAssist() ? "app" : "none");
  }, []);

  async function onToggleWakeWord(next: boolean) {
    if (next && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch {
        setWakeWordEnabled(true);
        return;
      }
    }
    setWakeWordEnabled(next);
  }

  function onToggle(next: boolean) {
    setEnabled(next);
    if (!next || !viaKodi || device) return;
    // Acceso da qui: diventa un satellite di KODI, nella stanza del telefono o del tablet se Home Assistant la sa.
    const hass = findHass();
    const app = hass ? guessThisDevice(hass, navigator.userAgent) : null;
    tellKodi(app?.area_id ? { area_id: app.area_id } : {}).catch(() => {});
  }

  const phrase = haWakeWordName || t("voice.kodiPhrase");

  return (
    <div className="space-y-4">
      <SettingsToggle
        checked={enabled}
        onChange={onToggle}
        label={t(viaKodi ? "settings.voiceSatellite.kodi.enabled" : "settings.voiceSatellite.enabled")}
        description={t(viaKodi ? "settings.voiceSatellite.kodi.enabledHint" : "settings.voiceSatellite.enabledHint").replace("{phrase}", phrase)}
      />
      {mic === "app" ? <SettingsAlert tone="ok">{t("settings.voiceSatellite.micApp").replace("{phrase}", phrase)}</SettingsAlert> : null}
      {mic === "none" ? <SettingsAlert tone="error">{t("settings.voiceSatellite.micNone")}</SettingsAlert> : null}
      {enabled && viaKodi && !device ? <SettingsAlert tone="error">{t("settings.voiceSatellite.kodi.waiting")}</SettingsAlert> : null}
      {enabled && viaKodi && elsewhere ? <SettingsAlert tone="error">{t("settings.voiceSatellite.kodi.elsewhere")}</SettingsAlert> : null}
      <SettingsGroup title={t("settings.voiceSatellite.wakeWord")} description={t(viaKodi ? "settings.voiceSatellite.wakeWordHintHa" : "settings.voiceSatellite.wakeWordHint")}>
        <SettingsToggle
          checked={enabled && wakeWordEnabled}
          onChange={(v) => {
            if (!enabled) return;
            void onToggleWakeWord(v);
          }}
          label={t("settings.voiceSatellite.wakeWordEnabled")}
          description={t("settings.voiceSatellite.wakeWordEnabledHint")}
        />
        <SettingsField label={t("settings.voiceSatellite.wakeWordPhrase")}>
          <SettingsSelect value={wakeWord ?? ""} onChange={(e) => setWakeWordId(e.target.value)} disabled={!enabled || !wakeWord} data-voice="phrase">
            {wakeWord ? null : <option value="">{t("voice.wakeLoading")}</option>}
            {kodi === "present" ? <option value={KODI_WAKE_WORD_ID}>{phrase}</option> : null}
            {WAKE_WORD_IDS.map((id) => (
              <option key={id} value={id}>
                {t(WAKE_WORD_MODELS[id].labelKey)}
                {kodi === "present" ? ` ${t("settings.voiceSatellite.onDevice")}` : ""}
              </option>
            ))}
          </SettingsSelect>
        </SettingsField>
        {enabled && viaKodi && device && !elsewhere && wakeWordEnabled && mic === "browser" ? <SatelliteStatus phrase={phrase} /> : null}
        {!viaKodi && wakeWordEnabled && wakeWordStatus === "denied" ? (
          <SettingsAlert tone="error">{t("settings.voiceSatellite.wakeWordDenied")}</SettingsAlert>
        ) : null}
        {!viaKodi && wakeWordEnabled && wakeWordStatus === "error" ? (
          <SettingsAlert tone="error">
            {wakeWordError === "nomics" ? t("settings.voiceSatellite.wakeWordNoMic") : t("settings.voiceSatellite.wakeWordError")}
          </SettingsAlert>
        ) : null}
      </SettingsGroup>
      {enabled && viaKodi && device ? <PlaceSettings /> : null}
      {enabled && viaKodi && device ? <AnswerSettings /> : null}
      {viaKodi ? null : <PipelineSettings />}
      <SettingsGroup title={t("settings.voiceSatellite.requirements")} description={t("settings.voiceSatellite.requirementsHint")} />
    </div>
  );
}

/** Voce di base: quale pipeline di Assist esegue i comandi. */
function PipelineSettings() {
  const { t } = useTranslation();
  const pipelineId = useVoiceSatelliteStore((s) => s.pipelineId);
  const setPipelineId = useVoiceSatelliteStore((s) => s.setPipelineId);
  const [pipelines, setPipelines] = useState<PipelineList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch("/api/ha/assist/pipelines")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data?.error === "No HA connection"
              ? t("settings.voiceSatellite.noHa")
              : data?.error || t("settings.voiceSatellite.pipelinesError")
          );
        }
        return data as PipelineList;
      })
      .then((list) => {
        if (!cancelled) setPipelines(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : t("settings.voiceSatellite.pipelinesError"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  return (
    <SettingsGroup title={t("settings.voiceSatellite.pipeline")} description={t("settings.voiceSatellite.pipelineHint")}>
      {loading ? <p className="text-sm text-gray-500 dark:text-gray-400">{t("settings.voiceSatellite.loading")}</p> : null}
      {error ? <SettingsAlert tone="error">{error}</SettingsAlert> : null}
      {pipelines ? (
        <SettingsField label={t("settings.voiceSatellite.pipeline")}>
          <SettingsSelect value={pipelineId} onChange={(e) => setPipelineId(e.target.value)} data-voice="pipeline">
            <option value="">{t("settings.voiceSatellite.preferredPipeline")}</option>
            {pipelines.pipelines.map((pipeline) => (
              <option key={pipeline.id} value={pipeline.id}>
                {pipeline.name}
                {pipeline.language ? ` (${pipeline.language})` : ""}
              </option>
            ))}
          </SettingsSelect>
        </SettingsField>
      ) : null}
    </SettingsGroup>
  );
}

/** «Ti sto ascoltando» con la barra del microfono, oppure cosa non va e come si sistema. */
function SatelliteStatus({ phrase }: { phrase: string }) {
  const { t } = useTranslation();
  const phase = useVoiceSatelliteStore((s) => s.satellitePhase);
  const problem = useVoiceSatelliteStore((s) => s.satelliteProblem);
  const bar = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let smooth = 0;
    const timer = setInterval(() => {
      const { db, at } = readVoiceLevel();
      const target = Date.now() - at < 500 ? levelToUnit(db) : 0;
      smooth = Math.max(target, smooth * 0.8);
      if (bar.current) bar.current.style.width = `${Math.round(smooth * 100)}%`;
    }, 80);
    return () => clearInterval(timer);
  }, []);

  if (problem) return <SettingsAlert tone="error">{t(`settings.voiceSatellite.problem.${problem}`)}</SettingsAlert>;
  if (phase === "offline") return <SettingsAlert tone="error">{t("settings.voiceSatellite.status.offline")}</SettingsAlert>;
  const text =
    phase === "starting" || phase === "off"
      ? t("settings.voiceSatellite.status.starting")
      : phase === "armed"
        ? t("settings.voiceSatellite.status.armed").replace("{phrase}", phrase)
        : t("settings.voiceSatellite.status.heard").replace("{phrase}", phrase);
  return (
    <div className="rounded-xl border border-black/10 px-3.5 py-3 dark:border-white/15" data-voice-status={phase}>
      <p className="text-base font-medium text-[#111827] dark:text-[#f3f4f6]">{text}</p>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15" aria-hidden>
        <span ref={bar} className="block h-full rounded-full bg-emerald-500" style={{ width: 0 }} />
      </div>
      <p className="mt-2 text-sm text-[#4b5563] dark:text-[#c4c4cc]">{t("settings.voiceSatellite.status.barHint")}</p>
    </div>
  );
}

/** Stanza, cassa e voce di questo satellite: stanno in Home Assistant, le stesse di KODI → Configura. */
function PlaceSettings() {
  const { t, language } = useTranslation();
  const device = useVoiceSatelliteStore((s) => s.kodiDevice);
  const pipelineId = useVoiceSatelliteStore((s) => s.kodiInfo?.pipeline ?? "");
  const [areas, setAreas] = useState<{ area_id: string; name: string }[]>([]);
  const [speakers, setSpeakers] = useState<HaSpeaker[]>([]);
  const [voices, setVoices] = useState<HaVoice[]>([]);
  const [error, setError] = useState(false);
  const room = device?.area_id ?? "";
  const speaker = device?.cassa ?? "";
  const voice = device?.voce ?? "";

  const save = useCallback((change: { area_id?: string; cassa?: string; voce?: string }) => {
    setError(false);
    tellKodi(change).catch(() => setError(true));
  }, []);

  useEffect(() => {
    const refresh = () => {
      const hass = findHass();
      if (!hass) return;
      setAreas(
        Object.values(hass.areas ?? {})
          .filter((a): a is { area_id: string; name: string } => Boolean(a))
          .sort((a, b) => a.name.localeCompare(b.name, "it"))
      );
      setSpeakers(listSpeakers(hass, room || null));
    };
    refresh();
    const timer = setInterval(refresh, 4_000);
    return () => clearInterval(timer);
  }, [room]);

  useEffect(() => {
    let cancelled = false;
    const hass = findHass();
    if (!hass) return;
    listVoices(hass, language)
      .then((list) => {
        if (!cancelled) setVoices(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [language, pipelineId]);

  const groups = useMemo(() => {
    const map = new Map<string, HaVoice[]>();
    for (const v of voices) map.set(v.engineName, [...(map.get(v.engineName) ?? []), v]);
    return [...map.entries()];
  }, [voices]);
  const rooms = useMemo(() => {
    const map = new Map<string, HaSpeaker[]>();
    for (const s of speakers) map.set(s.area ?? "", [...(map.get(s.area ?? "") ?? []), s]);
    return [...map.entries()];
  }, [speakers]);
  const speakerKnown = speaker === "" || speakers.some((s) => s.id === speaker);
  const key = (v: HaVoice) => `${v.engine}|${v.language}|${v.voice ?? ""}`;
  const known = voice === "" || voices.some((v) => key(v) === voice);

  const speakerSelect = (
    <SettingsSelect value={speaker} onChange={(e) => save({ cassa: e.target.value })} data-voice="speaker">
      <option value="">{t("settings.voiceSatellite.speakerHere")}</option>
      {speakerKnown ? null : <option value={speaker}>{speaker.replace(/^media_player\./, "")}</option>}
      {rooms.map(([name, list]) => (
        <optgroup key={name || "-"} label={name || t("settings.voiceSatellite.speakerNoRoom")}>
          {list.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </optgroup>
      ))}
    </SettingsSelect>
  );

  return (
    <SettingsGroup title={device?.nome ?? ""} description={t("settings.voiceSatellite.kodi.placeHint")}>
      <SettingsField label={t("settings.voiceSatellite.kodi.room")}>
        <SettingsSelect value={room} onChange={(e) => save({ area_id: e.target.value })} data-voice="room">
          <option value="">{t("settings.voiceSatellite.noRoom")}</option>
          {areas.map((a) => (
            <option key={a.area_id} value={a.area_id}>
              {a.name}
            </option>
          ))}
        </SettingsSelect>
      </SettingsField>
      <SettingsField label={t("settings.voiceSatellite.speaker")}>{speakerSelect}</SettingsField>
      <SettingsField label={t("settings.voiceSatellite.voice")}>
        <SettingsSelect value={voice} onChange={(e) => save({ voce: e.target.value })} data-voice="voice">
          <option value="">{t("settings.voiceSatellite.voicePipeline")}</option>
          {known ? null : <option value={voice}>{voice.split("|")[2] || voice.split("|")[0]}</option>}
          {groups.map(([engineName, list]) =>
            list.length === 1 && !list[0]?.voice ? (
              <option key={engineName} value={key(list[0] as HaVoice)}>
                {engineName}
              </option>
            ) : (
              <optgroup key={engineName} label={engineName}>
                {list.map((v) => (
                  <option key={key(v)} value={key(v)}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )
          )}
        </SettingsSelect>
      </SettingsField>
      {error ? <SettingsAlert tone="error">{t("settings.voiceSatellite.roomError")}</SettingsAlert> : null}
    </SettingsGroup>
  );
}

/** Come si comporta questo dispositivo mentre risponde. */
function AnswerSettings() {
  const { t } = useTranslation();
  const silentCommands = useVoiceSatelliteStore((s) => s.silentCommands);
  const followUp = useVoiceSatelliteStore((s) => s.followUp);
  const chime = useVoiceSatelliteStore((s) => s.chime);
  const duck = useVoiceSatelliteStore((s) => s.duck);
  const gain = useVoiceSatelliteStore((s) => s.gain);
  const set = useVoiceSatelliteStore((s) => s.set);

  return (
    <SettingsGroup title={t("settings.voiceSatellite.answer")} description={t("settings.voiceSatellite.answerHint")}>
      <SettingsToggle
        checked={silentCommands}
        onChange={(v) => set("silentCommands", v)}
        label={t("settings.voiceSatellite.silentCommands")}
        description={t("settings.voiceSatellite.silentCommandsHint")}
      />
      <SettingsField label={t("settings.voiceSatellite.followUp")}>
        <SettingsSelect value={followUp} onChange={(e) => set("followUp", e.target.value as VoiceFollowUp)} data-voice="follow">
          <option value="always">{t("settings.voiceSatellite.followUp.always")}</option>
          <option value="question">{t("settings.voiceSatellite.followUp.question")}</option>
          <option value="never">{t("settings.voiceSatellite.followUp.never")}</option>
        </SettingsSelect>
      </SettingsField>
      <SettingsToggle checked={chime} onChange={(v) => set("chime", v)} label={t("settings.voiceSatellite.chime")} description={t("settings.voiceSatellite.chimeHint")} />
      <SettingsToggle checked={duck} onChange={(v) => set("duck", v)} label={t("settings.voiceSatellite.duck")} description={t("settings.voiceSatellite.duckHint")} />
      <SettingsField label={t("settings.voiceSatellite.gain")}>
        <SettingsSelect value={gain} onChange={(e) => set("gain", e.target.value as VoiceGain)} data-voice="gain">
          <option value="low">{t("settings.voiceSatellite.gain.low")}</option>
          <option value="normal">{t("settings.voiceSatellite.gain.normal")}</option>
          <option value="high">{t("settings.voiceSatellite.gain.high")}</option>
        </SettingsSelect>
      </SettingsField>
    </SettingsGroup>
  );
}
