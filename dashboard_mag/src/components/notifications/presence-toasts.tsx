"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { usePresenceAlerts, usePresenceMap } from "@/lib/device-settings";
import { presencePhrase, type PersonSnapshot, type PresenceEvent } from "@/lib/presence";
import { playUiClick } from "@/lib/ui-click";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { usePresenceStore } from "@/stores/presence-store";
import { PersonAvatar } from "./person-avatar";
import { PersonSheet } from "./person-sheet";
import { PresenceMap } from "./presence-map";
import { usePerson } from "./use-person";

const TOAST_MS = 12_000;

/** Tiene d'occhio le persone di Home Assistant e mostra «è rientrato / è uscito» con la mappa. */
export function PresenceAlerts() {
  const enabled = usePresenceAlerts();
  const states = useEntityStateStore((s) => s.states);
  const updatedAt = useEntityStateStore((s) => s.updatedAt);
  const events = usePresenceStore((s) => s.events);
  const update = usePresenceStore((s) => s.update);
  const openEntityId = usePresenceStore((s) => s.openEntityId);

  useEffect(() => {
    if (!enabled || updatedAt == null) return;
    const people: PersonSnapshot[] = [];
    for (const entity of Object.values(states)) {
      if (!entity?.entity_id.startsWith("person.")) continue;
      const changed = entity.last_changed ? Date.parse(entity.last_changed) : NaN;
      people.push({
        entityId: entity.entity_id,
        name: (entity.attributes?.friendly_name as string | undefined)?.trim() || entity.entity_id.slice(7),
        state: entity.state,
        lastChanged: Number.isFinite(changed) ? changed : undefined,
      });
    }
    if (people.length > 0 && update(people).length > 0) {
      try {
        playUiClick();
      } catch {
        // suono facoltativo
      }
    }
  }, [enabled, states, updatedAt, update]);

  if (!enabled) return null;
  const toasts = events.filter((e) => e.toast).slice(0, 2);
  return (
    <>
      {toasts.length > 0 ? (
        // Sopra il salvaschermo: è lì che il tablet sta quasi sempre.
        <div className="pointer-events-none fixed right-4 top-4 z-[10000] flex flex-col items-end gap-3" aria-live="polite">
          {toasts.map((event) => (
            <PresenceToast key={event.id} event={event} />
          ))}
        </div>
      ) : null}
      {openEntityId ? <PersonSheet entityId={openEntityId} /> : null}
    </>
  );
}

function PresenceToast({ event }: { event: PresenceEvent }) {
  const { t } = useTranslation();
  const showMap = usePresenceMap();
  const hideToast = usePresenceStore((s) => s.hideToast);
  const open = usePresenceStore((s) => s.open);
  const person = usePerson(event.entityId);

  useEffect(() => {
    const timer = window.setTimeout(() => hideToast(event.id), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [event.id, hideToast]);

  const title = presencePhrase(event.name, event.direction);
  return (
    <div
      role="status"
      data-presence-toast
      className="pointer-events-auto relative w-[340px] overflow-hidden rounded-[24px] border border-white/60 bg-white/95 shadow-[0_18px_50px_rgba(0,0,0,0.28)] animate-in fade-in slide-in-from-top-2 duration-300 dark:border-white/10 dark:bg-[#1b1a21]"
    >
      <button
        type="button"
        onClick={() => {
          hideToast(event.id);
          open(event.entityId);
        }}
        className="block w-full text-left"
      >
        <span className="flex items-center gap-3 p-3 pr-12">
          <PersonAvatar entityId={event.entityId} name={event.name} className="h-11 w-11 rounded-full ring-1 ring-black/5" />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-gray-900 dark:text-white">{title}</span>
            <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
              {person.zone ? t("presence.inZone").replace("{zone}", person.zone) : t("presence.now")}
            </span>
          </span>
        </span>
        {showMap && person.lat != null && person.lon != null ? (
          <PresenceMap lat={person.lat} lon={person.lon} width={340} height={130} entityId={event.entityId} name={event.name} />
        ) : null}
      </button>
      <button
        type="button"
        onClick={() => hideToast(event.id)}
        aria-label={t("notifications.dismiss")}
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
