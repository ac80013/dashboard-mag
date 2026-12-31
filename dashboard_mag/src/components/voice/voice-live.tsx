"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Check, Keyboard, X } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { levelToUnit, readVoiceLevel } from "@/lib/voice-level";
import { useVoiceSatelliteStore } from "@/stores/voice-satellite-store";

/**
 * Quello che si vede mentre si parla al tablet: un anello che ascolta, pensa e risponde, in basso al centro.
 * Sta sopra a tutto, salvaschermo compreso, e non blocca la dashboard: un tocco sull'anello interrompe.
 */
export function VoiceLive() {
  const { t } = useTranslation();
  const phase = useVoiceSatelliteStore((s) => s.satellitePhase);
  const problem = useVoiceSatelliteStore((s) => s.satelliteProblem);
  const follow = useVoiceSatelliteStore((s) => s.followListening);
  const transcript = useVoiceSatelliteStore((s) => s.transcript);
  const speech = useVoiceSatelliteStore((s) => s.speech);
  const open = useVoiceSatelliteStore((s) => s.open);
  const setOpen = useVoiceSatelliteStore((s) => s.setOpen);
  const requestCancelListen = useVoiceSatelliteStore((s) => s.requestCancelListen);
  const orb = useRef<HTMLButtonElement | null>(null);

  const visible =
    !open &&
    (phase === "listening" || phase === "processing" || phase === "responding" || phase === "done" || (phase === "error" && !problem));

  // L'anello segue la voce: si scrive una variabile CSS, senza ridisegnare la pagina.
  useEffect(() => {
    if (!visible || phase !== "listening") return;
    let frame = 0;
    let smooth = 0;
    const tick = () => {
      const { db, at } = readVoiceLevel();
      const target = Date.now() - at < 400 ? levelToUnit(db) : 0;
      smooth += (target - smooth) * 0.25;
      orb.current?.style.setProperty("--voice-level", smooth.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, visible]);

  if (!visible || typeof document === "undefined") return null;

  const text =
    phase === "listening"
      ? follow
        ? t("voice.followUp")
        : t("voice.listening")
      : phase === "processing"
        ? transcript || t("voice.processing")
        : phase === "responding"
          ? speech
          : phase === "done"
            ? speech || t("voice.done")
            : t("voice.noAnswer");

  return createPortal(
    <div
      data-voice-live={phase}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[10002] flex justify-center px-6 pb-8 pt-28 voice-live-shade"
      role="status"
      aria-live="polite"
    >
      <div className="flex max-w-[min(92vw,56rem)] items-center gap-5">
        <button
          ref={orb}
          type="button"
          onClick={requestCancelListen}
          aria-label={t("voice.interrupt")}
          className={cn("voice-orb pointer-events-auto", `voice-orb-${phase}`)}
        >
          <span className="voice-orb-ring" aria-hidden />
          <span className="voice-orb-core" aria-hidden>
            {phase === "done" ? <Check className="h-8 w-8" strokeWidth={3} /> : phase === "error" ? <X className="h-8 w-8" strokeWidth={3} /> : null}
          </span>
        </button>
        <div className="min-w-0">
          {phase === "responding" && transcript ? <p className="truncate text-base text-white/70">{transcript}</p> : null}
          <p
            className={cn(
              "text-balance font-medium leading-snug text-white [text-shadow:0_1px_12px_rgba(0,0,0,0.55)]",
              text.length > 160 ? "line-clamp-4 text-lg" : text.length > 70 ? "line-clamp-3 text-xl" : "text-2xl"
            )}
          >
            {text}
          </p>
        </div>
        {phase === "listening" && !follow ? (
          <button
            type="button"
            onClick={() => {
              requestCancelListen();
              setOpen(true);
            }}
            aria-label={t("voice.placeholder")}
            className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <Keyboard className="h-5 w-5" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
