"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { SettingsAlert, SettingsGroup } from "@/components/settings/settings-panel";
import { notifyCardArtChanged, useCardArt } from "@/hooks/use-card-art";
import { CARD_ART_DEFS, CARD_ART_GROUP_LABELS, type CardArtDef } from "@/lib/card-art";
import { withBasePath } from "@/lib/base-path";

function Slot({
  def,
  state,
  label,
  url,
  busy,
  onPick,
  onRemove,
}: {
  def: CardArtDef;
  state: string;
  label: string;
  url?: string;
  busy: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex w-32 flex-col gap-1.5" data-card-art-slot={`${def.kind}-${state}`}>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-gray-50 text-gray-400 hover:border-[#4700B5] disabled:opacity-50 dark:border-white/20 dark:bg-white/5"
        aria-label={`${def.label} – ${label}: carica immagine`}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={withBasePath(url)} alt="" className="h-full w-full object-contain" />
        ) : (
          <ImagePlus className="h-6 w-6" aria-hidden />
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
      <div className="flex items-center justify-between gap-1">
        <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{label}</span>
        {url ? (
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            className="rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-red-600 disabled:opacity-50 dark:hover:bg-white/10"
            aria-label={`${def.label} – ${label}: togli immagine`}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Libreria «Immagini card»: un'immagine per ogni tipo di card e stato, usata da tutte le card dello stesso tipo. */
export function CardArtSettings() {
  const library = useCardArt();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function upload(def: CardArtDef, state: string, file: File) {
    setBusy(`${def.kind}-${state}`);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("kind", def.kind);
      form.set("state", state);
      form.set("file", file);
      const res = await fetch("/api/card-art", { method: "POST", body: form });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Caricamento non riuscito.");
      notifyCardArtChanged();
      setMessage({ tone: "ok", text: "Immagine salvata." });
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Caricamento non riuscito." });
    } finally {
      setBusy(null);
    }
  }

  async function remove(def: CardArtDef, state: string) {
    setBusy(`${def.kind}-${state}`);
    setMessage(null);
    try {
      const res = await fetch(`/api/card-art?kind=${def.kind}&state=${state}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Impossibile togliere l'immagine.");
      notifyCardArtChanged();
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Impossibile togliere l'immagine." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <SettingsGroup
        description="Carica una volta sola l'immagine di ogni tipo e stato: tutte le card dello stesso tipo la usano da sole e cambiano quando cambia lo stato. Una card con una sua immagine (Aspetto → Sfondo) usa quella. Le scene e i pulsanti si riconoscono dal nome (ingresso, uscita, riposino, buongiorno, buonanotte, pulizie) oppure si sceglie nelle opzioni della card."
      />
      {message ? <SettingsAlert tone={message.tone}>{message.text}</SettingsAlert> : null}
      {(Object.keys(CARD_ART_GROUP_LABELS) as (keyof typeof CARD_ART_GROUP_LABELS)[]).map((group) => (
        <SettingsGroup key={group} title={CARD_ART_GROUP_LABELS[group]}>
          <div className="space-y-5">
            {CARD_ART_DEFS.filter((d) => d.group === group).map((def) => (
              <div key={def.kind} className="space-y-2">
                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{def.label}</p>
                <div className="flex flex-wrap gap-3">
                  {def.states.map((s) => (
                    <Slot
                      key={s.id}
                      def={def}
                      state={s.id}
                      label={s.label}
                      url={library[def.kind]?.[s.id]}
                      busy={busy === `${def.kind}-${s.id}`}
                      onPick={(file) => void upload(def, s.id, file)}
                      onRemove={() => void remove(def, s.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SettingsGroup>
      ))}
    </div>
  );
}
