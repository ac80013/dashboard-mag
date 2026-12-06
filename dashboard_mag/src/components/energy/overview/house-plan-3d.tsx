"use client";

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  Baby,
  Bath,
  BedDouble,
  Blinds,
  CarFront,
  ChefHat,
  Droplets,
  Fan,
  Fence,
  Flame,
  Lightbulb,
  Music,
  Plug,
  Snowflake,
  Sofa,
  Thermometer,
  Trees,
  WashingMachine,
  Zap,
  DoorClosed,
} from "lucide-react";
import {
  ISO_SCALE,
  PLAN_COLS,
  PLAN_ROWS,
  iso,
  planViewBox,
  roomLiveInfo,
  screenDeltaToGrid,
  sortRoomsBackToFront,
  tryMoveRoom,
  type Box,
  type HousePlan,
  type PlanRoom,
  type RoomKind,
  type RoomLive,
} from "@/lib/house-plan";
import { Furniture, pts, shade } from "@/components/energy/overview/house-plan-furniture";
import { useEntityStateStore } from "@/stores/entity-state-store";

const FLOOR_COLORS: Record<RoomKind, string> = {
  cucina: "#e9dcc6",
  bagno: "#cfe4ec",
  living: "#e8d4b1",
  camera: "#ddd5e8",
  cameretta: "#f4d9df",
  giardino: "#b6dc9d",
  balcone: "#dad6cd",
  garage: "#c8ccd2",
  lavanderia: "#d5e7e1",
  tecnico: "#ced3dd",
  altro: "#e6e6e6",
};

const KIND_ICONS: Record<RoomKind, typeof Sofa> = {
  cucina: ChefHat,
  bagno: Bath,
  living: Sofa,
  camera: BedDouble,
  cameretta: Baby,
  giardino: Trees,
  balcone: Fence,
  garage: CarFront,
  lavanderia: WashingMachine,
  tecnico: Plug,
  altro: DoorClosed,
};

/** Finestre sulle due pareti di fondo; la tapparella le copre in base a quante sono aperte. */
function Windows({ room, live, dark }: { room: PlanRoom; live: RoomLive; dark: boolean }): ReactNode {
  const { w, h, kind } = room;
  if (kind === "giardino" || kind === "balcone" || kind === "garage" || kind === "tecnico") return null;
  const o = { x: room.x, y: room.y };
  const P = (gx: number, gy: number, gz = 0) => iso(o.x + gx, o.y + gy, gz);
  const glass = live.lit ? "#ffe9a8" : dark ? "#3a4a66" : "#bfe0f5";
  const frame = dark ? "#8b90a0" : "#ffffff";
  // 0 = tutta chiusa, 1 = tutta aperta
  const openRatio = live.covers ? (live.covers.total ? live.covers.open / live.covers.total : 1) : 1;
  const z0 = 0.14;
  const z1 = 0.4;
  const winBack = (gx0: number, gx1: number, key: string) => {
    const quad = [P(gx0, 0, z0), P(gx1, 0, z0), P(gx1, 0, z1), P(gx0, 0, z1)];
    const shutterTop = z1 - (z1 - z0) * (1 - openRatio);
    const shut = [P(gx0, 0, shutterTop), P(gx1, 0, shutterTop), P(gx1, 0, z1), P(gx0, 0, z1)];
    return (
      <g key={key}>
        <polygon points={pts(quad)} fill={glass} stroke={frame} strokeWidth={2} />
        {live.covers && openRatio < 1 ? <polygon points={pts(shut)} fill={dark ? "#555a66" : "#9aa3b2"} stroke={frame} strokeWidth={1} /> : null}
      </g>
    );
  };
  const winLeft = (gy0: number, gy1: number, key: string) => {
    const quad = [P(0, gy0, z0), P(0, gy1, z0), P(0, gy1, z1), P(0, gy0, z1)];
    const shutterTop = z1 - (z1 - z0) * (1 - openRatio);
    const shut = [P(0, gy0, shutterTop), P(0, gy1, shutterTop), P(0, gy1, z1), P(0, gy0, z1)];
    return (
      <g key={key}>
        <polygon points={pts(quad)} fill={glass} stroke={frame} strokeWidth={2} />
        {live.covers && openRatio < 1 ? <polygon points={pts(shut)} fill={dark ? "#555a66" : "#9aa3b2"} stroke={frame} strokeWidth={1} /> : null}
      </g>
    );
  };
  return (
    <>
      {w >= 2 ? winBack(Math.max(0.4, w / 2 - 0.6), Math.min(w - 0.4, w / 2 + 0.6), "b") : null}
      {h >= 3 ? winLeft(Math.max(0.5, h / 2 - 0.55), Math.min(h - 0.5, h / 2 + 0.55), "l") : null}
    </>
  );
}

type Pt2 = { x: number; y: number };

function RoomShape({
  room,
  live,
  dark,
  selected,
  editing,
}: {
  room: PlanRoom;
  live: RoomLive;
  dark: boolean;
  selected: boolean;
  editing: boolean;
}) {
  const lit = live.lit;
  const { w, h, kind } = room;
  const o = { x: room.x, y: room.y };
  const P = (gx: number, gy: number, gz = 0) => iso(o.x + gx, o.y + gy, gz);
  const outdoor = kind === "giardino" || kind === "balcone";
  const H = kind === "giardino" ? 0.1 : kind === "balcone" ? 0.28 : 0.5;
  const T = 0.14;
  let floor = FLOOR_COLORS[kind];
  if (dark) floor = shade(floor, -0.42);
  const wall = dark ? "#4a4e5a" : "#f5f2eb";
  const wallEdge = dark ? "#6a6f7d" : "#d6d1c6";
  const slab = dark ? "#2e3038" : "#c9c4b8";
  const center = P(w / 2, h / 2, 0);
  const glowId = `glow-${room.id}`;
  return (
    <g data-room-id={room.id}>
      {/* ombra */}
      <polygon points={pts([P(0.15, 0.15, -T), P(w + 0.2, 0.15, -T), P(w + 0.2, h + 0.2, -T), P(0.15, h + 0.2, -T)])} fill="rgba(0,0,0,0.10)" transform="translate(6 8)" />
      {/* bordo (spessore del pavimento) */}
      <polygon points={pts([P(0, h, 0), P(w, h, 0), P(w, h, -T), P(0, h, -T)])} fill={slab} />
      <polygon points={pts([P(w, 0, 0), P(w, h, 0), P(w, h, -T), P(w, 0, -T)])} fill={shade(slab, -0.14)} />
      {/* pavimento */}
      <polygon points={pts([P(0, 0, 0), P(w, 0, 0), P(w, h, 0), P(0, h, 0)])} fill={floor} stroke={wallEdge} strokeWidth={1} />
      {kind === "living" || kind === "camera" || kind === "cameretta" || kind === "altro" ? (
        // parquet: listelli
        <g stroke={dark ? "rgba(255,255,255,0.07)" : "rgba(120,80,30,0.14)"} strokeWidth={1}>
          {Array.from({ length: Math.max(0, Math.floor(h * 2) - 1) }, (_, i) => (
            <line key={`p${i}`} x1={P(0, (i + 1) / 2).x} y1={P(0, (i + 1) / 2).y} x2={P(w, (i + 1) / 2).x} y2={P(w, (i + 1) / 2).y} />
          ))}
        </g>
      ) : null}
      {kind === "giardino" ? (
        <g>
          {Array.from({ length: Math.max(0, Math.floor(h) ) }, (_, i) =>
            i % 2 === 0 ? (
              <polygon key={`g${i}`} points={pts([P(0, i), P(w, i), P(w, i + 1), P(0, i + 1)])} fill={dark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.18)"} />
            ) : null
          )}
        </g>
      ) : null}
      {kind === "garage" || kind === "bagno" || kind === "cucina" || kind === "lavanderia" ? (
        // piastrelle: righe leggere
        <g stroke={dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)"} strokeWidth={1}>
          {Array.from({ length: Math.max(0, Math.floor(w) - 1) }, (_, i) => (
            <line key={`x${i}`} x1={P(i + 1, 0).x} y1={P(i + 1, 0).y} x2={P(i + 1, h).x} y2={P(i + 1, h).y} />
          ))}
          {Array.from({ length: Math.max(0, Math.floor(h) - 1) }, (_, i) => (
            <line key={`y${i}`} x1={P(0, i + 1).x} y1={P(0, i + 1).y} x2={P(w, i + 1).x} y2={P(w, i + 1).y} />
          ))}
        </g>
      ) : null}
      {/* ombra morbida lungo le pareti */}
      <polygon points={pts([P(0, 0, 0), P(w, 0, 0), P(w, 0.32, 0), P(0, 0.32, 0)])} fill="rgba(0,0,0,0.08)" />
      <polygon points={pts([P(0, 0.32, 0), P(0.32, 0.32, 0), P(0.32, h, 0), P(0, h, 0)])} fill="rgba(0,0,0,0.07)" />
      {lit ? (
        <>
          <defs>
            <radialGradient id={glowId} cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#ffe08a" stopOpacity={dark ? 0.85 : 0.7} />
              <stop offset="100%" stopColor="#ffd25a" stopOpacity={dark ? 0.3 : 0.18} />
            </radialGradient>
          </defs>
          <polygon points={pts([P(0, 0, 0), P(w, 0, 0), P(w, h, 0), P(0, h, 0)])} fill={`url(#${glowId})`} />
        </>
      ) : null}
      {/* pareti di fondo */}
      <polygon points={pts([P(0, 0, 0), P(w, 0, 0), P(w, 0, H), P(0, 0, H)])} fill={outdoor ? shade(wall, dark ? 0 : -0.05) : wall} fillOpacity={outdoor ? 0.7 : 0.96} stroke={wallEdge} strokeWidth={1} />
      <polygon points={pts([P(0, 0, 0), P(0, h, 0), P(0, h, H), P(0, 0, H)])} fill={outdoor ? shade(wall, dark ? 0 : -0.05) : shade(wall, -0.05)} fillOpacity={outdoor ? 0.7 : 0.96} stroke={wallEdge} strokeWidth={1} />
      {lit && !outdoor ? (
        <>
          <polygon points={pts([P(0, 0, 0), P(w, 0, 0), P(w, 0, H), P(0, 0, H)])} fill="#ffe9a8" fillOpacity={0.25} />
          <polygon points={pts([P(0, 0, 0), P(0, h, 0), P(0, h, H), P(0, 0, H)])} fill="#ffe9a8" fillOpacity={0.2} />
        </>
      ) : null}
      <Windows room={room} live={live} dark={dark} />
      {!outdoor && kind !== "tecnico" && w >= 4 ? (
        <g>
          <polygon points={pts([P(w - 1.15, 0, 0), P(w - 0.45, 0, 0), P(w - 0.45, 0, 0.4), P(w - 1.15, 0, 0.4)])} fill={dark ? "#5b4a3c" : "#b08968"} stroke={dark ? "#8b90a0" : "#ffffff"} strokeWidth={1.5} />
          <circle cx={P(w - 0.58, 0, 0.2).x} cy={P(w - 0.58, 0, 0.2).y} r={2} fill="#e5c07b" />
        </g>
      ) : null}
      {!outdoor && kind !== "tecnico" && h >= 4 ? (
        <g>
          <polygon points={pts([P(0, h - 1.15, 0), P(0, h - 0.45, 0), P(0, h - 0.45, 0.4), P(0, h - 1.15, 0.4)])} fill={dark ? "#4d3f33" : "#9c7556"} stroke={dark ? "#8b90a0" : "#ffffff"} strokeWidth={1.5} />
        </g>
      ) : null}
      {/* battiscopa e bordo superiore delle pareti */}
      {!outdoor ? (
        <>
          <polyline points={pts([P(w, 0, H), P(0, 0, H), P(0, h, H)])} fill="none" stroke={dark ? "#8b90a0" : "#ffffff"} strokeWidth={3} strokeLinejoin="round" />
        </>
      ) : null}
      <Furniture room={room} live={live} dark={dark} />
      {selected && editing ? (
        <polygon
          points={pts([P(0, 0, 0), P(w, 0, 0), P(w, h, 0), P(0, h, 0)])}
          fill="rgba(71,0,181,0.12)"
          stroke="#4700B5"
          strokeWidth={3}
          strokeDasharray="8 5"
        />
      ) : null}
      {/* zona di tocco */}
      <polygon
        points={pts([P(0, 0, H), P(w, 0, H), P(w, h, 0), P(0, h, 0)])}
        fill="transparent"
        data-hit=""
      />
      <circle cx={center.x} cy={center.y} r={0.1} fill="transparent" />
    </g>
  );
}

type Chip = { key: string; icon: typeof Zap; text: string; color: string };

function RoomLabel({ room, dark, live }: { room: PlanRoom; dark: boolean; live: RoomLive }) {
  const Icon = KIND_ICONS[room.kind];
  const lit = live.lit;
  const c = iso(room.x + room.w / 2, room.y + room.h / 2 + Math.min(0.5, room.h * 0.15), 0);
  const muted = dark ? "#c8cad2" : "#4E5D73";
  const chips: Chip[] = [];
  if (room.lights.length > 0) {
    chips.push({
      key: "l",
      icon: Lightbulb,
      text: room.lights.length > 1 ? `${live.lightsOn}/${room.lights.length}` : "",
      color: lit ? "#d99a00" : muted,
    });
  }
  if (live.powerText) chips.push({ key: "w", icon: Zap, text: live.powerText, color: muted });
  if (live.tempText) chips.push({ key: "t", icon: Thermometer, text: live.tempText, color: muted });
  if (live.humidityText) chips.push({ key: "h", icon: Droplets, text: live.humidityText, color: muted });
  if (live.climateMode) {
    const m = live.climateMode;
    if (m === "heat" || m === "heating") chips.push({ key: "c", icon: Flame, text: "", color: "#e0662c" });
    else if (m === "cool" || m === "cooling") chips.push({ key: "c", icon: Snowflake, text: "", color: "#2b8fd6" });
    else if (m !== "off") chips.push({ key: "c", icon: Fan, text: "", color: "#2b8fd6" });
  }
  if (live.covers) {
    const { open, total } = live.covers;
    chips.push({ key: "v", icon: Blinds, text: total === 1 ? (open ? "aperta" : "chiusa") : `${open}/${total}`, color: muted });
  }
  if (live.mediaPlaying) chips.push({ key: "m", icon: Music, text: "", color: "#7c3aed" });

  const chipW = (ch: Chip) => 16 + (ch.text ? 4 + ch.text.length * 6.6 : 0) + 10;
  const nameW = Math.min(room.w * 70, Math.max(70, room.name.length * 8 + 34));
  const maxRow = Math.max(nameW, Math.min(Math.max(150, room.w * 62), 250));
  const rows: Chip[][] = [];
  let cur: Chip[] = [];
  let curW = 0;
  for (const ch of chips) {
    const cw = chipW(ch);
    if (cur.length > 0 && curW + cw > maxRow) {
      rows.push(cur);
      cur = [];
      curW = 0;
    }
    cur.push(ch);
    curW += cw;
  }
  if (cur.length > 0) rows.push(cur);
  const rowWidths = rows.map((r) => r.reduce((a, ch) => a + chipW(ch), 0));
  const width = Math.max(nameW, ...rowWidths) + 6;
  const height = 28 + (rows.length ? 8 : 0) + rows.length * 18;
  return (
    <g transform={`translate(${c.x} ${c.y})`} pointerEvents="none">
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={14}
        fill={dark ? "rgba(24,24,30,0.8)" : "rgba(255,255,255,0.88)"}
        stroke={dark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.08)"}
      />
      <svg x={-width / 2 + 8} y={-height / 2 + 6} width={16} height={16} viewBox="0 0 24 24">
        <Icon width={24} height={24} color={lit ? "#d99a00" : dark ? "#d4d4dc" : "#4b5563"} strokeWidth={2} />
      </svg>
      <text x={-width / 2 + 29} y={-height / 2 + 18} fontSize={13} fontWeight={700} fill={dark ? "#f3f4f6" : "#1B2437"}>
        {room.name.length > 18 ? `${room.name.slice(0, 17)}…` : room.name}
      </text>
      {rows.map((row, ri) => {
        let x = -rowWidths[ri] / 2;
        const y = -height / 2 + 40 + ri * 18;
        return (
          <g key={ri}>
            {row.map((ch) => {
              const X = x;
              x += chipW(ch);
              const I = ch.icon;
              return (
                <g key={ch.key}>
                  <svg x={X} y={y - 11} width={14} height={14} viewBox="0 0 24 24">
                    <I width={24} height={24} color={ch.color} strokeWidth={2.2} fill={ch.key === "l" && lit ? "#ffd54a" : "none"} />
                  </svg>
                  {ch.text ? (
                    <text x={X + 18} y={y} fontSize={12} fontWeight={600} fill={dark ? "#d8dae2" : "#3b4a60"}>
                      {ch.text}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

export function HousePlan3D({
  plan,
  dark,
  editing = false,
  selectedId = null,
  onSelect = () => undefined,
  onChange = () => undefined,
  onOpenRoom = () => undefined,
}: {
  plan: HousePlan;
  dark: boolean;
  editing?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (next: HousePlan) => void;
  onOpenRoom?: (room: PlanRoom) => void;
}) {
  const states = useEntityStateStore((s) => s.states);
  const svgRef = useRef<SVGSVGElement>(null);
  const [frozen, setFrozen] = useState<Box | null>(null);
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);

  const liveBox = useMemo(() => {
    if (editing) return planViewBox([{ x: -0.5, y: -0.5, w: PLAN_COLS + 1, h: PLAN_ROWS + 1 }]);
    return planViewBox(plan.rooms.map((r) => ({ x: r.x - 0.5, y: r.y - 0.5, w: r.w + 1, h: r.h + 1 })));
  }, [plan.rooms, editing]);
  const ground = useMemo(() => {
    if (!editing && plan.rooms.length === 0) return null;
    let x0 = -0.5;
    let y0 = -0.5;
    let x1 = PLAN_COLS + 0.5;
    let y1 = PLAN_ROWS + 0.5;
    if (!editing) {
      x0 = Math.min(...plan.rooms.map((r) => r.x)) - 0.5;
      y0 = Math.min(...plan.rooms.map((r) => r.y)) - 0.5;
      x1 = Math.max(...plan.rooms.map((r) => r.x + r.w)) + 0.5;
      y1 = Math.max(...plan.rooms.map((r) => r.y + r.h)) + 0.5;
    }
    return { x0, y0, x1, y1 };
  }, [plan.rooms, editing]);
  const box = frozen ?? liveBox;
  const ordered = useMemo(() => sortRoomsBackToFront(plan.rooms), [plan.rooms]);

  const roomInfo = (room: PlanRoom) => roomLiveInfo(room, states);

  function toSvgPoint(ev: { clientX: number; clientY: number }): { x: number; y: number } | null {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM?.();
    if (!svg || !ctm || !svg.createSVGPoint) return null;
    const p = svg.createSVGPoint();
    p.x = ev.clientX;
    p.y = ev.clientY;
    const r = p.matrixTransform(ctm.inverse());
    return { x: r.x, y: r.y };
  }

  function onRoomDown(ev: ReactPointerEvent, room: PlanRoom) {
    if (!editing) return;
    ev.stopPropagation();
    onSelect(room.id);
    const pt = toSvgPoint(ev);
    if (!pt) return;
    dragRef.current = { id: room.id, sx: pt.x, sy: pt.y, ox: room.x, oy: room.y };
    setFrozen(liveBox);
    (ev.currentTarget as Element).setPointerCapture?.(ev.pointerId);
  }

  function onMove(ev: ReactPointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const pt = toSvgPoint(ev);
    if (!pt) return;
    const g = screenDeltaToGrid(pt.x - d.sx, pt.y - d.sy, ISO_SCALE);
    const nx = Math.round(d.ox + g.gx);
    const ny = Math.round(d.oy + g.gy);
    const cur = plan.rooms.find((r) => r.id === d.id);
    if (cur && (cur.x !== nx || cur.y !== ny)) onChange(tryMoveRoom(plan, d.id, { x: nx, y: ny }));
  }

  function onUp() {
    if (dragRef.current) {
      dragRef.current = null;
      setFrozen(null);
    }
  }

  return (
    <svg
      ref={svgRef}
      data-house-plan
      viewBox={`${box.minX} ${box.minY} ${box.width} ${box.height}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full select-none"
      style={{ touchAction: editing ? "none" : "auto", fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClick={() => {
        if (editing) onSelect(null);
      }}
      role="img"
      aria-label="Piantina della casa"
    >
      {ground ? (
        <g pointerEvents="none">
          <polygon
            points={pts([iso(ground.x0 + 0.3, ground.y0 + 0.4, -0.2), iso(ground.x1 + 0.3, ground.y0 + 0.4, -0.2), iso(ground.x1 + 0.3, ground.y1 + 0.4, -0.2), iso(ground.x0 + 0.3, ground.y1 + 0.4, -0.2)])}
            fill="rgba(0,0,0,0.10)"
          />
          <polygon points={pts([iso(ground.x0, ground.y1, 0), iso(ground.x1, ground.y1, 0), iso(ground.x1, ground.y1, -0.16), iso(ground.x0, ground.y1, -0.16)])} fill={dark ? "#1b1d23" : "#b9bfb0"} />
          <polygon points={pts([iso(ground.x1, ground.y0, 0), iso(ground.x1, ground.y1, 0), iso(ground.x1, ground.y1, -0.16), iso(ground.x1, ground.y0, -0.16)])} fill={dark ? "#15171c" : "#a2a898"} />
          <polygon
            points={pts([iso(ground.x0, ground.y0, 0), iso(ground.x1, ground.y0, 0), iso(ground.x1, ground.y1, 0), iso(ground.x0, ground.y1, 0)])}
            fill={dark ? "#262a31" : "#e6ebdf"}
            stroke={dark ? "#3a3f48" : "#cfd5c6"}
          />
          {editing ? (
            <g stroke={dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.07)"} strokeWidth={1}>
              {Array.from({ length: PLAN_COLS + 1 }, (_, i) => (
                <line key={`gx${i}`} x1={iso(i, 0).x} y1={iso(i, 0).y} x2={iso(i, PLAN_ROWS).x} y2={iso(i, PLAN_ROWS).y} />
              ))}
              {Array.from({ length: PLAN_ROWS + 1 }, (_, i) => (
                <line key={`gy${i}`} x1={iso(0, i).x} y1={iso(0, i).y} x2={iso(PLAN_COLS, i).x} y2={iso(PLAN_COLS, i).y} />
              ))}
            </g>
          ) : null}
        </g>
      ) : null}
      {ordered.map((room) => {
        const info = roomInfo(room);
        return (
          <g
            key={room.id}
            role="button"
            tabIndex={0}
            aria-label={room.name}
            style={{ cursor: editing ? "grab" : "pointer", outline: "none" }}
            onPointerDown={(ev) => onRoomDown(ev, room)}
            onClick={(ev) => {
              ev.stopPropagation();
              if (editing) onSelect(room.id);
              else onOpenRoom(room);
            }}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                if (editing) onSelect(room.id);
                else onOpenRoom(room);
              }
            }}
          >
            <RoomShape room={room} live={info} dark={dark} selected={selectedId === room.id} editing={editing} />
          </g>
        );
      })}
      {ordered.map((room) => {
        const info = roomInfo(room);
        return <RoomLabel key={`l-${room.id}`} room={room} dark={dark} live={info} />;
      })}
    </svg>
  );
}

