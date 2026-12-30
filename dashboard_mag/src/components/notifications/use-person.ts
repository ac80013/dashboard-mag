"use client";

import { useEntityStateStore } from "@/stores/entity-state-store";
import { isKnownPersonState } from "@/lib/presence";

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Quello che serve di una persona: dov'è adesso, da quando e la batteria del telefono. */
export function usePerson(entityId: string | null) {
  const entity = useEntityStateStore((s) => (entityId ? s.states[entityId] : undefined));
  const source = entity?.attributes?.source;
  const batteryId = typeof source === "string" && source.startsWith("device_tracker.") ? `sensor.${source.slice(15)}_battery_level` : null;
  const batteryState = useEntityStateStore((s) => (batteryId ? s.states[batteryId]?.state : undefined));
  const state = entity?.state ?? "unknown";
  const battery = batteryState != null && batteryState !== "" ? number(Number(batteryState)) : null;
  const changed = entity?.last_changed ? Date.parse(entity.last_changed) : NaN;
  return {
    name: (entity?.attributes?.friendly_name as string | undefined) ?? "",
    known: isKnownPersonState(state),
    home: state === "home",
    /** Nome della zona, se è in una zona diversa da casa. */
    zone: isKnownPersonState(state) && state !== "home" && state !== "not_home" ? state : null,
    lat: number(entity?.attributes?.latitude),
    lon: number(entity?.attributes?.longitude),
    since: Number.isFinite(changed) ? changed : null,
    battery,
  };
}
