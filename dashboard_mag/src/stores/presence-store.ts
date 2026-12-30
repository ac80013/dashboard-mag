"use client";

import { create } from "zustand";
import { applyPresence, type PersonSnapshot, type PresenceEvent } from "@/lib/presence";

const KEY = "dashboard.presence";

type Saved = { known: Record<string, string>; events: PresenceEvent[] };

/** Si salva su questo dispositivo: se la pagina si ricarica non si perde chi è entrato e uscito. */
function load(): Saved {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    const known = data?.known && typeof data.known === "object" && !Array.isArray(data.known) ? data.known : {};
    const events = Array.isArray(data?.events)
      ? data.events.filter((e) => e && typeof e.entityId === "string" && typeof e.at === "number" && (e.direction === "in" || e.direction === "out"))
      : [];
    return { known, events: events.map((e) => ({ ...e, toast: false })) };
  } catch {
    return { known: {}, events: [] };
  }
}

function save(data: Saved) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // facoltativo
  }
}

type PresenceStore = Saved & {
  loaded: boolean;
  /** Persona di cui è aperta la scheda con la mappa. */
  openEntityId: string | null;
  update: (people: PersonSnapshot[], now?: number) => PresenceEvent[];
  hideToast: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  open: (entityId: string | null) => void;
};

export const usePresenceStore = create<PresenceStore>((set, get) => ({
  known: {},
  events: [],
  loaded: false,
  openEntityId: null,
  /** Aggiorna con le persone di Home Assistant; restituisce i nuovi avvisi da mostrare. */
  update: (people, now = Date.now()) => {
    const before: Saved = get().loaded ? { known: get().known, events: get().events } : load();
    const next = applyPresence(people, before.known, before.events, now);
    if (!next.changed && get().loaded) return [];
    save({ known: next.known, events: next.events });
    set({ known: next.known, events: next.events, loaded: true });
    return next.events.filter((e) => e.toast && !before.events.some((b) => b.id === e.id));
  },
  hideToast: (id) => set({ events: get().events.map((e) => (e.id === id ? { ...e, toast: false } : e)) }),
  remove: (id) => {
    const events = get().events.filter((e) => e.id !== id);
    save({ known: get().known, events });
    set({ events });
  },
  clear: () => {
    save({ known: get().known, events: [] });
    set({ events: [] });
  },
  open: (openEntityId) => set({ openEntityId }),
}));
