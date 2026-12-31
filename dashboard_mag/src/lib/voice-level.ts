/** Livello del microfono, 12 volte al secondo: fuori da React, così non ridisegna la pagina a ogni pezzo di audio. */

export type VoiceLevel = { db: number; sending: boolean; at: number };

let current: VoiceLevel = { db: -100, sending: false, at: 0 };

export function publishVoiceLevel(db: number, sending: boolean): void {
  current = { db, sending, at: Date.now() };
}

export function readVoiceLevel(): VoiceLevel {
  return current;
}

/** Da dBFS a 0–1 per le animazioni: -60 (silenzio) … -18 (voce vicina). */
export function levelToUnit(db: number): number {
  return Math.min(1, Math.max(0, (db + 60) / 42));
}
