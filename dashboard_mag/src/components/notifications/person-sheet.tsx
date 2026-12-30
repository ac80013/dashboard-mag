"use client";

import { useEffect, useState } from "react";
import { BatteryMedium, Home, MapPin, Minus, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";
import { usePresenceMap } from "@/lib/device-settings";
import { clockLabel, MAP_MAX_ZOOM, MAP_MIN_ZOOM } from "@/lib/presence";
import { usePresenceStore } from "@/stores/presence-store";
import { PersonAvatar } from "./person-avatar";
import { PresenceMap } from "./presence-map";
import { usePerson } from "./use-person";

/** Scheda di una persona: dov'è adesso, da quando, mappa e batteria del telefono. */
export function PersonSheet({ entityId }: { entityId: string }) {
  const { t } = useTranslation();
  const open = usePresenceStore((s) => s.open);
  const showMap = usePresenceMap();
  const person = usePerson(entityId);
  const [zoom, setZoom] = useState(15);
  const close = () => open(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const place = !person.known
    ? t("person.unavailable")
    : person.home
      ? t("person.home")
      : person.zone ?? t("person.away");
  const since = person.known && person.since ? ` ${t("presence.since").replace("{time}", clockLabel(person.since))}` : "";
  const zoomBtn =
    "flex h-11 w-11 items-center justify-center rounded-xl bg-white/90 text-gray-700 shadow disabled:opacity-40 dark:bg-[#1b1a21]/90 dark:text-gray-100";

  return (
    <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-200" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={person.name}
        data-person-sheet
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-[380px] flex-col items-center gap-4 rounded-[32px] border border-white/60 bg-white p-5 pt-7 shadow-2xl dark:border-white/10 dark:bg-[#1b1a21]"
      >
        <button
          type="button"
          onClick={close}
          aria-label={t("editPanel.close")}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:bg-black/5 dark:text-gray-300 dark:hover:bg-white/10"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
        <div className="relative">
          <PersonAvatar entityId={entityId} name={person.name} className="h-24 w-24 rounded-full text-3xl shadow-md ring-4 ring-gray-100 dark:ring-white/15" />
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-white text-white dark:border-[#1b1a21]",
              person.home ? "bg-emerald-500" : "bg-gray-400"
            )}
            aria-hidden
          >
            {person.home ? <Home className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
          </span>
        </div>
        <div className="text-center">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{person.name}</h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            {place}
            {since}
          </p>
        </div>
        {showMap && person.lat != null && person.lon != null ? (
          <div className="relative">
            <PresenceMap lat={person.lat} lon={person.lon} zoom={zoom} width={338} height={210} entityId={entityId} name={person.name} className="rounded-[22px]" />
            <div className="absolute left-2 top-2 flex flex-col gap-1.5">
              <button type="button" className={zoomBtn} disabled={zoom >= MAP_MAX_ZOOM} onClick={() => setZoom((z) => Math.min(MAP_MAX_ZOOM, z + 1))} aria-label={t("presence.zoomIn")}>
                <Plus className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className={zoomBtn} disabled={zoom <= MAP_MIN_ZOOM} onClick={() => setZoom((z) => Math.max(MAP_MIN_ZOOM, z - 1))} aria-label={t("presence.zoomOut")}>
                <Minus className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
        {person.battery != null ? (
          <p className="flex w-full items-center justify-between rounded-2xl bg-black/[0.04] px-4 py-3 text-sm text-gray-700 dark:bg-white/5 dark:text-gray-200">
            {t("presence.phoneBattery")}
            <span className={cn("flex items-center gap-1.5 font-semibold", person.battery <= 20 && "text-red-600 dark:text-red-400")}>
              <BatteryMedium className="h-4 w-4" aria-hidden />
              {Math.round(person.battery)}%
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
