"use client";

import { useEffect, useState } from "react";
import type { CardArtLibrary } from "@/lib/card-art";

export const CARD_ART_CHANGED_EVENT = "card-art-changed";

let cache: CardArtLibrary | null = null;
let inflight: Promise<CardArtLibrary> | null = null;

async function load(force = false): Promise<CardArtLibrary> {
  if (cache && !force) return cache;
  if (inflight && !force) return inflight;
  inflight = fetch("/api/card-art")
    .then((r) => (r.ok ? r.json() : { library: {} }))
    .then((data: { library?: CardArtLibrary }) => {
      cache = data.library ?? {};
      return cache;
    })
    .catch(() => cache ?? {})
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Libreria delle immagini delle card (vuota finché non arriva dal server). */
export function useCardArt(): CardArtLibrary {
  const [library, setLibrary] = useState<CardArtLibrary>(cache ?? {});
  useEffect(() => {
    let alive = true;
    const refresh = (force: boolean) => {
      void load(force).then((next) => {
        if (alive) setLibrary(next);
      });
    };
    refresh(false);
    const onChanged = () => refresh(true);
    window.addEventListener(CARD_ART_CHANGED_EVENT, onChanged);
    return () => {
      alive = false;
      window.removeEventListener(CARD_ART_CHANGED_EVENT, onChanged);
    };
  }, []);
  return library;
}

export function notifyCardArtChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CARD_ART_CHANGED_EVENT));
}
