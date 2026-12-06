"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus, RotateCw, Trash2, X } from "lucide-react";
import {
  FURNITURE_CATALOG,
  FURNITURE_TYPES,
  PLAN_COLS,
  PLAN_ROWS,
  ROOM_PRESETS,
  addFurniture,
  addRoom,
  moveFurniture,
  removeFurniture,
  removeRoom,
  resetFurniture,
  roomFurniture,
  rotateFurniture,
  rotateRoom,
  tryMoveRoom,
  updateRoom,
  type FurnitureType,
  type HousePlan,
  type PlanRoom,
} from "@/lib/house-plan";

const chip =
  "inline-flex min-h-10 items-center gap-1 rounded-full border border-gray-200 bg-white px-3 text-sm font-medium text-gray-800 hover:bg-gray-50 dark:border-white/10 dark:bg-white/10 dark:text-gray-100 dark:hover:bg-white/15";
const chipOn = "!border-[#4700B5] !bg-[#4700B5] !text-white";
const iconBtn =
  "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40 dark:border-white/10 dark:bg-white/10 dark:text-gray-100";
const input =
  "h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-gray-100";
const label = "mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300";

type RoomLink = { areaId: string; name: string; temperatureEntityId?: string | null };

export type PlanEntity = {
  entity_id: string;
  state?: string;
  attributes?: Record<string, unknown>;
};

type Kind = "light" | "cover" | "media_player" | "climate" | "temperature" | "humidity" | "power";

function name(e: PlanEntity): string {
  const f = e.attributes?.friendly_name;
  return typeof f === "string" && f ? f : e.entity_id;
}

/** Entità adatte a ogni campo. Se i sensori non dichiarano la classe, mostra tutti i sensori. */
export function planEntityOptions(entities: PlanEntity[], kind: Kind): PlanEntity[] {
  const domain = (e: PlanEntity) => e.entity_id.split(".")[0];
  if (kind === "light" || kind === "cover" || kind === "media_player" || kind === "climate") {
    return entities.filter((e) => domain(e) === kind);
  }
  const sensors = entities.filter((e) => domain(e) === "sensor");
  const cls = (e: PlanEntity) => String(e.attributes?.device_class ?? "");
  const unit = (e: PlanEntity) => String(e.attributes?.unit_of_measurement ?? "");
  const match = sensors.filter((e) => {
    if (kind === "temperature") return cls(e) === "temperature" || unit(e) === "°C" || unit(e) === "°F";
    if (kind === "humidity") return cls(e) === "humidity" || (unit(e) === "%" && /umid|humid/i.test(`${e.entity_id} ${name(e)}`));
    return cls(e) === "power" || unit(e) === "W" || unit(e) === "kW";
  });
  return match.length > 0 ? match : sensors;
}

function Datalists({ entities }: { entities: PlanEntity[] }) {
  const kinds: Kind[] = ["light", "cover", "media_player", "climate", "temperature", "humidity", "power"];
  return (
    <>
      {kinds.map((k) => (
        <datalist key={k} id={`plan-dl-${k}`}>
          {planEntityOptions(entities, k)
            .slice(0, 600)
            .map((e) => (
              <option key={e.entity_id} value={e.entity_id}>
                {name(e)}
              </option>
            ))}
        </datalist>
      ))}
    </>
  );
}

function EntityList({
  title,
  kind,
  values,
  placeholder,
  onChange,
}: {
  title: string;
  kind: Kind;
  values: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const id = draft.trim();
    if (id && !values.includes(id)) onChange([...values, id]);
    setDraft("");
  };
  return (
    <div>
      <p className={label}>{title}</p>
      {values.length > 0 ? (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {values.map((id) => (
            <button key={id} type="button" className={chip} onClick={() => onChange(values.filter((v) => v !== id))} title="Togli">
              {id} <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <input
          className={input}
          list={`plan-dl-${kind}`}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
        />
        <button type="button" className={chip} onClick={add}>
          Aggiungi
        </button>
      </div>
    </div>
  );
}

function EntityOne({
  id,
  title,
  kind,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  title: string;
  kind: Kind;
  value?: string;
  placeholder: string;
  onChange: (next: string | undefined) => void;
}) {
  return (
    <div>
      <label className={label} htmlFor={id}>
        {title}
      </label>
      <input
        id={id}
        className={input}
        list={`plan-dl-${kind}`}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value.trim() || undefined)}
      />
    </div>
  );
}

/** Aggiungere, togliere, spostare e collegare le stanze della piantina (si usa dalle Impostazioni). */
export function HousePlanEditor({
  plan,
  selected,
  selectedFurnitureId = null,
  entities = [],
  onChange,
  onSelect,
  onSelectFurniture = () => undefined,
}: {
  plan: HousePlan;
  selected: PlanRoom | null;
  selectedFurnitureId?: string | null;
  entities?: PlanEntity[];
  onChange: (next: HousePlan) => void;
  onSelect: (id: string | null) => void;
  onSelectFurniture?: (roomId: string, furnitureId: string | null) => void;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [links, setLinks] = useState<RoomLink[]>([]);
  const datalists = useMemo(() => <Datalists entities={entities} />, [entities]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/room-dashboards", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setLinks(list as RoomLink[]);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function add(kind: (typeof ROOM_PRESETS)[number]["kind"]) {
    const next = addRoom(plan, kind);
    if (!next) {
      setNotice("Non c'è più spazio: togli una stanza o rimpicciolisci le altre.");
      return;
    }
    setNotice(null);
    onChange(next);
    onSelect(next.rooms[next.rooms.length - 1].id);
  }

  const move = (dx: number, dy: number) => {
    if (!selected) return;
    onChange(tryMoveRoom(plan, selected.id, { x: selected.x + dx, y: selected.y + dy }));
  };
  const resize = (dw: number, dh: number) => {
    if (!selected) return;
    const w = Math.min(PLAN_COLS, Math.max(1, selected.w + dw));
    const h = Math.min(PLAN_ROWS, Math.max(1, selected.h + dh));
    onChange(tryMoveRoom(plan, selected.id, { w, h }));
  };
  const patch = (p: Partial<PlanRoom>) => selected && onChange(updateRoom(plan, selected.id, p));

  return (
    <div data-house-plan-editor className="space-y-3">
      {datalists}

      <div>
        <p className={label}>Aggiungi una stanza</p>
        <div className="flex flex-wrap gap-2">
          {ROOM_PRESETS.map((p) => (
            <button key={p.kind} type="button" className={chip} onClick={() => add(p.kind)}>
              <Plus className="h-4 w-4" aria-hidden /> {p.name}
            </button>
          ))}
          <button type="button" className={chip} onClick={() => add("altro")}>
            <Plus className="h-4 w-4" aria-hidden /> Altra stanza
          </button>
        </div>
        {notice ? <p className="mt-2 text-sm text-red-600">{notice}</p> : null}
      </div>

      {plan.rooms.length > 0 ? (
        <div>
          <p className={label}>Le tue stanze (tocca per modificarla, oppure toccala nell&apos;anteprima)</p>
          <div className="flex flex-wrap gap-2">
            {plan.rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`${chip} ${selected?.id === r.id ? chipOn : ""}`}
                onClick={() => onSelect(selected?.id === r.id ? null : r.id)}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {selected ? (
        <div className="space-y-3 rounded-2xl border border-gray-200 p-3 dark:border-white/10">
          <div>
            <label className={label} htmlFor="plan-room-name">
              Nome
            </label>
            <input id="plan-room-name" className={input} value={selected.name} onChange={(e) => patch({ name: e.target.value.slice(0, 40) })} />
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div>
              <p className={label}>Sposta</p>
              <div className="flex gap-1.5">
                <button type="button" className={iconBtn} onClick={() => move(-1, 0)} aria-label="Sposta a sinistra">
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" className={iconBtn} onClick={() => move(0, -1)} aria-label="Sposta in alto">
                  <ArrowUp className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" className={iconBtn} onClick={() => move(0, 1)} aria-label="Sposta in basso">
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" className={iconBtn} onClick={() => move(1, 0)} aria-label="Sposta a destra">
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
            <div>
              <p className={label}>Ruota</p>
              <button type="button" className={`${iconBtn} w-auto gap-1.5 px-3 text-sm font-medium`} onClick={() => onChange(rotateRoom(plan, selected.id))} aria-label="Ruota la stanza di 90 gradi">
                <RotateCw className="h-4 w-4" aria-hidden /> 90°
              </button>
            </div>
            <div>
              <p className={label}>Larghezza</p>
              <div className="flex gap-1.5">
                <button type="button" className={iconBtn} onClick={() => resize(-1, 0)} aria-label="Più stretta">
                  <Minus className="h-4 w-4" aria-hidden />
                </button>
                <span className="inline-flex h-10 min-w-8 items-center justify-center text-sm tabular-nums text-gray-800 dark:text-gray-100">{selected.w}</span>
                <button type="button" className={iconBtn} onClick={() => resize(1, 0)} aria-label="Più larga">
                  <Plus className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
            <div>
              <p className={label}>Profondità</p>
              <div className="flex gap-1.5">
                <button type="button" className={iconBtn} onClick={() => resize(0, -1)} aria-label="Meno profonda">
                  <Minus className="h-4 w-4" aria-hidden />
                </button>
                <span className="inline-flex h-10 min-w-8 items-center justify-center text-sm tabular-nums text-gray-800 dark:text-gray-100">{selected.h}</span>
                <button type="button" className={iconBtn} onClick={() => resize(0, 1)} aria-label="Più profonda">
                  <Plus className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          <FurniturePanel
            plan={plan}
            room={selected}
            selectedFurnitureId={selectedFurnitureId}
            onChange={onChange}
            onSelectFurniture={onSelectFurniture}
          />

          <EntityList title="Luci" kind="light" values={selected.lights} placeholder="light.soggiorno" onChange={(lights) => patch({ lights })} />
          <EntityList title="Tapparelle" kind="cover" values={selected.covers} placeholder="cover.tapparella_soggiorno" onChange={(covers) => patch({ covers })} />
          <EntityList title="Media (musica, TV)" kind="media_player" values={selected.media} placeholder="media_player.soggiorno" onChange={(media) => patch({ media })} />

          <div className="grid gap-3 sm:grid-cols-2">
            <EntityOne id="plan-room-climate" title="Clima (termostato / condizionatore)" kind="climate" value={selected.climate} placeholder="climate.soggiorno" onChange={(climate) => patch({ climate })} />
            <EntityOne id="plan-room-temp" title="Temperatura (sensore)" kind="temperature" value={selected.tempEntity} placeholder="sensor.temperatura_soggiorno" onChange={(tempEntity) => patch({ tempEntity })} />
            <EntityOne id="plan-room-humidity" title="Umidità (sensore)" kind="humidity" value={selected.humidityEntity} placeholder="sensor.umidita_soggiorno" onChange={(humidityEntity) => patch({ humidityEntity })} />
            <EntityOne id="plan-room-power" title="Consumo (sensore W)" kind="power" value={selected.powerEntity} placeholder="sensor.consumo_soggiorno" onChange={(powerEntity) => patch({ powerEntity })} />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Se colleghi un clima, temperatura e umidità vengono letti da lì (se non scegli un sensore apposta).
          </p>

          <div>
            <label className={label} htmlFor="plan-room-link">
              Al tocco apri la stanza
            </label>
            <select
              id="plan-room-link"
              className={input}
              value={selected.link ?? ""}
              onChange={(e) => {
                const areaId = e.target.value;
                const found = links.find((l) => l.areaId === areaId);
                patch({ link: areaId || undefined, ...(found?.temperatureEntityId && !selected.tempEntity ? { tempEntity: found.temperatureEntityId } : {}) });
              }}
            >
              <option value="">Nessuna (il tocco accende/spegne le luci)</option>
              {links.map((l) => (
                <option key={l.areaId} value={l.areaId}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 px-3 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-500/10"
            onClick={() => {
              onChange(removeRoom(plan, selected.id));
              onSelect(null);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Togli questa stanza
          </button>
        </div>
      ) : null}
    </div>
  );
}

const OUTDOOR_KINDS = new Set(["giardino", "balcone"]);

function FurniturePanel({
  plan,
  room,
  selectedFurnitureId,
  onChange,
  onSelectFurniture,
}: {
  plan: HousePlan;
  room: PlanRoom;
  selectedFurnitureId: string | null;
  onChange: (next: HousePlan) => void;
  onSelectFurniture: (roomId: string, furnitureId: string | null) => void;
}) {
  const list = roomFurniture(room);
  const current = list.find((f) => f.id === selectedFurnitureId) ?? null;
  const outdoor = OUTDOOR_KINDS.has(room.kind);
  const types = [...FURNITURE_TYPES].sort((a, b) => Number(Boolean(FURNITURE_CATALOG[b].outdoor) === outdoor) - Number(Boolean(FURNITURE_CATALOG[a].outdoor) === outdoor));
  const STEP = 0.25;
  const count: Record<string, number> = {};

  return (
    <div className="space-y-2 rounded-xl border border-dashed border-gray-300 p-3 dark:border-white/15">
      <p className={label}>Mobili della stanza (toccali o trascinali nell&apos;anteprima)</p>
      <div className="flex flex-wrap gap-2">
        {list.map((f) => {
          count[f.type] = (count[f.type] ?? 0) + 1;
          const n = count[f.type];
          return (
            <button
              key={f.id}
              type="button"
              className={`${chip} ${current?.id === f.id ? chipOn : ""}`}
              onClick={() => onSelectFurniture(room.id, current?.id === f.id ? null : f.id)}
            >
              {FURNITURE_CATALOG[f.type].label}
              {n > 1 ? ` ${n}` : ""}
            </button>
          );
        })}
        {list.length === 0 ? <span className="text-sm text-gray-500">Nessun mobile.</span> : null}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label className={label} htmlFor="plan-add-furniture">
            Aggiungi un mobile
          </label>
          <select
            id="plan-add-furniture"
            className={input}
            value=""
            onChange={(e) => {
              const type = e.target.value as FurnitureType;
              if (!type) return;
              const next = addFurniture(plan, room.id, type);
              onChange(next);
              const r = next.rooms.find((x) => x.id === room.id);
              const added = r ? roomFurniture(r)[roomFurniture(r).length - 1] : null;
              if (added) onSelectFurniture(room.id, added.id);
            }}
          >
            <option value="">Scegli…</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {FURNITURE_CATALOG[t].label}
              </option>
            ))}
          </select>
        </div>
        {room.furniture ? (
          <button
            type="button"
            className={chip}
            onClick={() => {
              onChange(resetFurniture(plan, room.id));
              onSelectFurniture(room.id, null);
            }}
          >
            Arredo predefinito
          </button>
        ) : null}
      </div>

      {current ? (
        <div className="flex flex-wrap items-end gap-3 border-t border-gray-200 pt-2 dark:border-white/10" data-furniture-controls>
          <div>
            <p className={label}>Sposta {FURNITURE_CATALOG[current.type].label.toLowerCase()}</p>
            <div className="flex gap-1.5">
              <button type="button" className={iconBtn} onClick={() => onChange(moveFurniture(plan, room.id, current.id, -STEP, 0))} aria-label="Mobile a sinistra">
                <ArrowLeft className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className={iconBtn} onClick={() => onChange(moveFurniture(plan, room.id, current.id, 0, -STEP))} aria-label="Mobile in alto">
                <ArrowUp className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className={iconBtn} onClick={() => onChange(moveFurniture(plan, room.id, current.id, 0, STEP))} aria-label="Mobile in basso">
                <ArrowDown className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className={iconBtn} onClick={() => onChange(moveFurniture(plan, room.id, current.id, STEP, 0))} aria-label="Mobile a destra">
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <div>
            <p className={label}>Ruota</p>
            <button type="button" className={`${iconBtn} w-auto gap-1.5 px-3 text-sm font-medium`} onClick={() => onChange(rotateFurniture(plan, room.id, current.id))} aria-label="Ruota il mobile di 90 gradi">
              <RotateCw className="h-4 w-4" aria-hidden /> 90°
            </button>
          </div>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 px-3 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-500/10"
            onClick={() => {
              onChange(removeFurniture(plan, room.id, current.id));
              onSelectFurniture(room.id, null);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Togli
          </button>
        </div>
      ) : null}
    </div>
  );
}
