"use client";

import type { ReactNode } from "react";
import { ISO_SCALE, iso, type PlanRoom, type RoomLive } from "@/lib/house-plan";

/** Mescola un colore #rrggbb con bianco (amount > 0) o nero (amount < 0). */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const target = amount >= 0 ? 255 : 0;
  const k = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (target - c) * k);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export function pts(points: { x: number; y: number }[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

type Item =
  | { t: "box"; x: number; y: number; dx: number; dy: number; z: number; dz: number; color: string }
  | { t: "cyl"; x: number; y: number; z: number; r: number; dz: number; color: string }
  | { t: "sph"; x: number; y: number; z: number; r: number; color: string }
  | { t: "flat"; pts: [number, number][]; color: string; opacity: number }
  | { t: "disc"; x: number; y: number; r: number; color: string; opacity: number };

const RX = Math.sqrt(1.5); // un cerchio di raggio r diventa un'ellisse di semiassi RX*r e RY*r (in celle)
const RY = Math.sqrt(0.5);

/** Mobili e arredi della stanza, disegnati nel suo sistema "non ruotato" e poi ruotati di rot × 90°. */
export function Furniture({ room, live, dark }: { room: PlanRoom; live: RoomLive; dark: boolean }): ReactNode {
  const { w, h, kind } = room;
  const rot = ((room.rot ?? 0) % 4 + 4) % 4;
  const lw = rot % 2 ? h : w;
  const lh = rot % 2 ? w : h;
  const P = (gx: number, gy: number, gz = 0) => iso(room.x + gx, room.y + gy, gz);
  const S = ISO_SCALE;

  const MP = (gx: number, gy: number): [number, number] =>
    rot === 0 ? [gx, gy] : rot === 1 ? [lh - gy, gx] : rot === 2 ? [lw - gx, lh - gy] : [gy, lw - gx];
  const col = (hex: string) => (dark ? shade(hex, -0.25) : hex);

  const items: Item[] = [];
  const box = (x: number, y: number, dx: number, dy: number, z: number, dz: number, color: string) => {
    if (dx <= 0 || dy <= 0 || dz <= 0) return;
    const [a, b] = MP(x, y);
    const [c, d] = MP(x + dx, y + dy);
    items.push({ t: "box", x: Math.min(a, c), y: Math.min(b, d), dx: Math.abs(c - a), dy: Math.abs(d - b), z, dz, color: col(color) });
  };
  const cyl = (x: number, y: number, z: number, r: number, dz: number, color: string) => {
    const [X, Y] = MP(x, y);
    items.push({ t: "cyl", x: X, y: Y, z, r, dz, color: col(color) });
  };
  const sph = (x: number, y: number, z: number, r: number, color: string) => {
    const [X, Y] = MP(x, y);
    items.push({ t: "sph", x: X, y: Y, z, r, color: col(color) });
  };
  const flat = (points: [number, number][], color: string, opacity = 1) =>
    items.push({ t: "flat", pts: points.map(([x, y]) => MP(x, y)), color: col(color), opacity });
  const disc = (x: number, y: number, r: number, color: string, opacity = 1) => {
    const [X, Y] = MP(x, y);
    items.push({ t: "disc", x: X, y: Y, r, color: col(color), opacity });
  };
  const rect = (x: number, y: number, dx: number, dy: number): [number, number][] => [
    [x, y],
    [x + dx, y],
    [x + dx, y + dy],
    [x, y + dy],
  ];

  switch (kind) {
    case "living": {
      const sl = Math.max(1.2, Math.min(2.4, lh - 0.7));
      const sy = lh / 2 - sl / 2;
      flat(rect(lw * 0.22, lh * 0.2, lw * 0.6, lh * 0.62), "#b4846a", 0.9);
      flat(rect(lw * 0.22 + 0.12, lh * 0.2 + 0.12, lw * 0.6 - 0.24, lh * 0.62 - 0.24), "#dcbb9d", 0.9);
      // TV su mobile basso
      box(0.12, lh / 2 - 0.85, 0.4, 1.7, 0, 0.3, "#5b4a3c");
      box(0.2, lh / 2 - 0.7, 0.08, 1.4, 0.3, 0.5, live.mediaPlaying ? "#6ec1ff" : "#161923");
      // divano
      box(lw - 1.15, sy, 0.95, sl, 0, 0.3, "#8f96a6");
      box(lw - 0.42, sy, 0.3, sl, 0.3, 0.42, "#7c8394");
      box(lw - 1.15, sy, 0.95, 0.22, 0.3, 0.22, "#7c8394");
      box(lw - 1.15, sy + sl - 0.22, 0.95, 0.22, 0.3, 0.22, "#7c8394");
      box(lw - 1.0, sy + 0.25, 0.55, sl / 2 - 0.27, 0.3, 0.1, "#a3abbb");
      box(lw - 1.0, sy + sl / 2 + 0.02, 0.55, sl / 2 - 0.27, 0.3, 0.1, "#a3abbb");
      // tavolino
      box(lw / 2 - 0.35, lh / 2 - 0.5, 0.8, 1.0, 0, 0.2, "#a97d52");
      box(lw / 2 - 0.3, lh / 2 - 0.45, 0.7, 0.9, 0.2, 0.02, "#d9ecf5");
      cyl(lw / 2 - 0.05, lh / 2, 0.22, 0.1, 0.1, "#e8d9c0");
      if (lw >= 4) {
        cyl(lw - 0.45, 0.45, 0, 0.17, 0.24, "#b0714a");
        sph(lw - 0.45, 0.45, 0.55, 0.36, "#5aa646");
        sph(lw - 0.55, 0.38, 0.8, 0.24, "#6cb653");
      }
      if (lh >= 3) {
        cyl(lw - 0.4, lh - 0.35, 0, 0.05, 0.9, "#4b4f58");
        cyl(lw - 0.4, lh - 0.35, 0.9, 0.2, 0.25, "#f3e2b3");
      }
      break;
    }
    case "cucina": {
      const cl = Math.max(1, lw - (lw >= 3 ? 0.95 : 0.24));
      box(0.12, 0.1, cl, 0.62, 0, 0.55, "#c7cbd3");
      box(0.1, 0.08, cl + 0.04, 0.66, 0.55, 0.05, "#e9ebef");
      box(Math.max(0.3, lw * 0.3), 0.22, 0.7, 0.42, 0.6, 0.02, "#7b8494");
      cyl(Math.max(0.3, lw * 0.3) + 0.35, 0.2, 0.6, 0.04, 0.22, "#a3a9b5");
      if (lw >= 3) {
        const hx = Math.max(1.4, lw * 0.62);
        for (const [dx, dy] of [[0, 0], [0.3, 0], [0, 0.26], [0.3, 0.26]] as const) cyl(hx + dx, 0.24 + dy, 0.6, 0.09, 0.02, "#1f2937");
        box(lw - 0.72, 0.1, 0.6, 0.62, 0, 0.98, "#e4e7ec");
        box(lw - 0.78, 0.5, 0.06, 0.2, 0.55, 0.3, "#9aa1ad");
      }
      if (lh >= 3) {
        box(0.1, 0.8, 0.62, Math.min(lh - 1.4, 1.5), 0, 0.55, "#c7cbd3");
        box(0.08, 0.78, 0.66, Math.min(lh - 1.4, 1.5) + 0.04, 0.55, 0.05, "#e9ebef");
      }
      if (lw >= 4 && lh >= 3) {
        box(lw / 2 - 0.9, lh - 1.3, 1.8, 0.75, 0, 0.5, "#d8c19c");
        box(lw / 2 - 0.95, lh - 1.35, 1.9, 0.85, 0.5, 0.05, "#f1e6d2");
        cyl(lw / 2 - 0.5, lh - 0.35, 0, 0.14, 0.32, "#8b5e3c");
        cyl(lw / 2 + 0.5, lh - 0.35, 0, 0.14, 0.32, "#8b5e3c");
      }
      break;
    }
    case "bagno": {
      const tl = Math.max(0.8, Math.min(1.7, lw - 0.24));
      flat(rect(Math.max(0.2, lw / 2 - 0.4), Math.max(1, lh - 1.1), 0.8, 0.6), "#7fb3c8", 0.85);
      box(0.12, 0.12, tl, 0.8, 0, 0.38, "#f6fafc");
      box(0.22, 0.2, tl - 0.2, 0.64, 0.38, 0.02, "#9fd3ea");
      cyl(0.12 + 0.12, 0.12 + 0.4, 0.4, 0.04, 0.22, "#b8bfca");
      const ty = Math.min(lh - 0.6, 1.5);
      box(Math.max(0.2, lw - 0.62), ty, 0.5, 0.36, 0, 0.3, "#ffffff");
      box(Math.max(0.2, lw - 0.62), ty - 0.1, 0.5, 0.12, 0.3, 0.3, "#f1f4f7");
      if (lh >= 2.5) {
        box(0.12, Math.min(lh - 0.7, 1.3), 0.5, 0.65, 0, 0.45, "#d8c19c");
        cyl(0.37, Math.min(lh - 0.7, 1.3) + 0.32, 0.45, 0.17, 0.05, "#ffffff");
      }
      break;
    }
    case "camera":
    case "cameretta": {
      const big = kind === "camera";
      const bw = big ? Math.min(1.7, Math.max(1, lw - 1.1)) : Math.min(1.0, Math.max(0.8, lw - 1.1));
      const bl = big ? Math.min(2.1, Math.max(1.2, lh - 0.8)) : Math.min(1.6, Math.max(1.1, lh - 0.8));
      const bx = 0.45;
      const by = 0.45;
      if (big) {
        flat(rect(bx - 0.2, by + bl * 0.35, bw + 0.4, bl * 0.8), "#c8bfe0", 0.85);
      } else {
        disc(lw * 0.6, lh * 0.65, 0.7, "#f2b6c4", 0.9);
      }
      box(bx, by - 0.12, bw, 0.12, 0, big ? 0.75 : 0.6, big ? "#6d5440" : "#e3a3b4"); // testiera
      box(bx, by, bw, bl, 0, 0.25, big ? "#8b6f55" : "#d889a0");
      box(bx + 0.02, by + 0.02, bw - 0.04, bl - 0.04, 0.25, 0.17, big ? "#f3f0fa" : "#fff3f6");
      box(bx + 0.02, by + bl * 0.38, bw - 0.04, bl * 0.62 - 0.02, 0.42, 0.05, big ? "#7a64b5" : "#f08fae");
      box(bx + 0.1, by + 0.1, Math.max(0.3, bw / 2 - 0.15), 0.34, 0.42, 0.1, "#ffffff");
      if (bw > 1.1) box(bx + bw / 2 + 0.05, by + 0.1, Math.max(0.3, bw / 2 - 0.15), 0.34, 0.42, 0.1, "#ffffff");
      box(0.08, by + 0.05, 0.3, 0.3, 0, 0.3, "#b9a088");
      cyl(0.23, by + 0.2, 0.3, 0.07, 0.18, "#f3e2b3");
      box(bx + bw + 0.08, by + 0.05, 0.3, 0.3, 0, 0.3, "#b9a088");
      if (big && lw >= 5) box(lw - 0.8, 0.1, 0.65, Math.min(2.1, lh - 0.3), 0, 0.95, "#c9b08f");
      if (!big && lw >= 3 && lh >= 3) {
        box(lw - 0.85, lh - 1.35, 0.6, 1.0, 0, 0.34, "#c9a574");
        cyl(lw - 1.1, lh - 0.85, 0, 0.14, 0.3, "#5b8fd6");
        box(lw - 0.5, 0.2, 0.22, 0.22, 0, 0.22, "#ef6b6b");
        box(lw - 0.9, 0.35, 0.22, 0.22, 0, 0.22, "#f3c34a");
      }
      break;
    }
    case "garage": {
      const cl = Math.max(1.6, Math.min(2.7, lw - 1.2));
      const cx = Math.max(0.5, (lw - cl) / 2);
      const cy0 = Math.max(0.5, lh / 2 - 0.55);
      box(cx, cy0, cl, 1.1, 0.14, 0.3, "#4f72a8");
      box(cx + cl * 0.22, cy0 + 0.1, cl * 0.52, 0.9, 0.44, 0.26, "#a9c2e0");
      box(cx + cl * 0.22 - 0.01, cy0 + 0.08, cl * 0.52 + 0.02, 0.94, 0.44, 0.02, "#dfeaf6");
      for (const [wx, wy] of [[0.28, -0.04], [cl - 0.4, -0.04], [0.28, 0.98], [cl - 0.4, 0.98]] as const) box(cx + wx, cy0 + wy, 0.3, 0.16, 0, 0.17, "#1f2430");
      box(cx + cl - 0.04, cy0 + 0.1, 0.05, 0.22, 0.28, 0.1, "#ffe9a0");
      box(cx + cl - 0.04, cy0 + 0.78, 0.05, 0.22, 0.28, 0.1, "#ffe9a0");
      if (lw >= 5) {
        box(lw - 0.5, 0.2, 0.35, Math.min(2.2, lh - 0.4), 0, 0.85, "#9aa3b2");
        box(lw - 0.48, 0.3, 0.3, 0.4, 0.85, 0.2, "#c2925b");
        box(lw - 0.48, 0.9, 0.3, 0.4, 0.85, 0.16, "#7ba66a");
      }
      break;
    }
    case "lavanderia": {
      box(0.2, 0.2, 0.75, 0.75, 0, 0.8, "#f1f4f8");
      cyl(0.575, 0.575, 0.8, 0.22, 0.02, "#9aa3b2");
      box(0.2, 0.2, 0.75, 0.08, 0.7, 0.06, "#d5dbe5");
      if (lw >= 3) {
        box(1.1, 0.2, 0.75, 0.75, 0, 0.8, "#e6ebf2");
        cyl(1.475, 0.575, 0.8, 0.22, 0.02, "#9aa3b2");
      }
      if (lh >= 2.5) {
        box(0.25, Math.min(lh - 0.7, 1.3), 0.45, 0.45, 0, 0.26, "#d9a066");
        box(0.28, Math.min(lh - 0.7, 1.3) + 0.03, 0.39, 0.39, 0.26, 0.06, "#f7f1e6");
      }
      break;
    }
    case "tecnico": {
      box(0.2, 0.2, 0.6, Math.max(0.8, Math.min(1.7, lh - 0.4)), 0, 1.0, "#8f97a5");
      for (let i = 0; i < 3; i += 1) box(0.28, 0.32 + i * 0.25, 0.12, 0.12, 1.0, 0.03, i === 1 ? "#f59e0b" : "#34d399");
      if (lw >= 3) {
        cyl(1.6, 0.65, 0, 0.3, 0.95, "#d1d5db");
        cyl(1.6, 0.65, 0.95, 0.3, 0.04, "#aeb4bf");
        box(0.8, 0.5, 0.8, 0.06, 0.7, 0.06, "#9aa3b2");
      }
      break;
    }
    case "giardino": {
      const tree = (x: number, y: number, s: number) => {
        cyl(x, y, 0, 0.09 * s, 0.5 * s, "#8b5e3c");
        sph(x, y, 0.5 * s, 0.5 * s, "#3f8a37");
        sph(x - 0.12 * s, y - 0.1 * s, 0.85 * s, 0.38 * s, "#59a84a");
        sph(x + 0.15 * s, y + 0.05 * s, 0.75 * s, 0.3 * s, "#6cbd58");
      };
      // laghetto e vialetto
      disc(Math.max(1.4, lw * 0.62), Math.max(1.1, lh * 0.55), Math.min(0.8, lh * 0.28), "#7fc4e6", 0.95);
      for (let i = 0; i < Math.min(5, Math.floor(lw)); i += 1) disc(0.5 + i * 0.7, lh - 0.45, 0.17, "#cfc8b8", 0.95);
      tree(0.65, 0.65, 1);
      if (lw >= 4) tree(lw - 0.8, Math.max(1, lh - 1.0), 0.8);
      if (lw >= 5) tree(lw * 0.45, 0.6, 0.65);
      for (const [fx, fy, c] of [[1.2, 1.5, "#f472b6"], [1.5, 1.3, "#fbbf24"], [Math.max(1.8, lw - 1.6), 0.8, "#f87171"]] as const) sph(fx, fy, 0.08, 0.08, c);
      break;
    }
    case "balcone": {
      box(0, lh - 0.07, lw, 0.07, 0, 0.32, "#cfd6df");
      box(lw - 0.07, 0, 0.07, lh, 0, 0.32, "#cfd6df");
      cyl(lw / 2, lh / 2, 0, 0.04, 0.28, "#4b5563");
      cyl(lw / 2, lh / 2, 0.28, 0.3, 0.03, "#c19a6b");
      cyl(lw / 2 - 0.55, lh / 2, 0, 0.13, 0.2, "#8b5e3c");
      cyl(lw / 2 + 0.55, lh / 2, 0, 0.13, 0.2, "#8b5e3c");
      cyl(0.35, 0.4, 0, 0.14, 0.22, "#b0714a");
      sph(0.35, 0.4, 0.4, 0.22, "#5aa646");
      break;
    }
    default:
      box(lw / 2 - 0.4, lh / 2 - 0.4, 0.8, 0.8, 0, 0.35, "#b9a088");
  }

  const flats = items.filter((i) => i.t === "flat" || i.t === "disc");
  const solids = items.filter((i) => i.t === "box" || i.t === "cyl" || i.t === "sph");
  const sortKey = (i: Item) => (i.t === "box" ? i.x + i.y + (i.dx + i.dy) / 2 : i.t === "cyl" || i.t === "sph" ? i.x + i.y : 0);
  const zOf = (i: Item) => (i.t === "box" || i.t === "cyl" || i.t === "sph" ? i.z : 0);
  solids.sort((a, b) => sortKey(a) - sortKey(b) || zOf(a) - zOf(b));

  const shadows = solids.map((i, idx) => {
    if (i.t === "box" && i.z < 0.05) {
      const q = [P(i.x + 0.08, i.y + 0.08), P(i.x + i.dx + 0.14, i.y + 0.08), P(i.x + i.dx + 0.14, i.y + i.dy + 0.14), P(i.x + 0.08, i.y + i.dy + 0.14)];
      return <polygon key={`sh${idx}`} points={pts(q)} fill="rgba(0,0,0,0.14)" />;
    }
    if ((i.t === "cyl" || i.t === "sph") && i.z < 0.05) {
      const p = P(i.x + 0.1, i.y + 0.1);
      const r = i.r;
      return <ellipse key={`sh${idx}`} cx={p.x} cy={p.y} rx={RX * r * S * 1.05} ry={RY * r * S * 1.05} fill="rgba(0,0,0,0.14)" />;
    }
    return null;
  });

  return (
    <g>
      {flats.map((i, idx) => {
        if (i.t === "flat") return <polygon key={`f${idx}`} points={pts(i.pts.map(([x, y]) => P(x, y)))} fill={i.color} opacity={i.opacity} />;
        if (i.t === "disc") {
          const p = P(i.x, i.y);
          return <ellipse key={`d${idx}`} cx={p.x} cy={p.y} rx={RX * i.r * S} ry={RY * i.r * S} fill={i.color} opacity={i.opacity} />;
        }
        return null;
      })}
      {shadows}
      {solids.map((i, idx) => {
        if (i.t === "box") return <AbsBox key={`b${idx}`} P={P} x={i.x} y={i.y} z={i.z} dx={i.dx} dy={i.dy} dz={i.dz} color={i.color} />;
        if (i.t === "cyl") {
          const bot = P(i.x, i.y, i.z);
          const top = P(i.x, i.y, i.z + i.dz);
          const rx = RX * i.r * S;
          const ry = RY * i.r * S;
          return (
            <g key={`c${idx}`}>
              <path d={`M${bot.x - rx},${top.y} L${bot.x - rx},${bot.y} A${rx},${ry} 0 0 0 ${bot.x + rx},${bot.y} L${bot.x + rx},${top.y} Z`} fill={shade(i.color, -0.14)} />
              <ellipse cx={top.x} cy={top.y} rx={rx} ry={ry} fill={shade(i.color, 0.12)} stroke="rgba(255,255,255,0.25)" strokeWidth={0.8} />
            </g>
          );
        }
        const p = P(i.x, i.y, i.z + i.r * 0.6);
        const rad = i.r * S * 0.8;
        return (
          <g key={`s${idx}`}>
            <circle cx={p.x} cy={p.y} r={rad} fill={shade(i.color, -0.12)} />
            <circle cx={p.x - rad * 0.18} cy={p.y - rad * 0.2} r={rad * 0.78} fill={i.color} />
            <circle cx={p.x - rad * 0.32} cy={p.y - rad * 0.38} r={rad * 0.3} fill={shade(i.color, 0.35)} opacity={0.55} />
          </g>
        );
      })}
    </g>
  );
}

/** Parallelepipedo isometrico in coordinate della stanza. */
function AbsBox({
  P,
  x,
  y,
  z,
  dx,
  dy,
  dz,
  color,
}: {
  P: (gx: number, gy: number, gz?: number) => { x: number; y: number };
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  color: string;
}) {
  return (
    <g stroke="rgba(0,0,0,0.10)" strokeWidth={0.6} strokeLinejoin="round">
      <polygon points={pts([P(x, y + dy, z + dz), P(x + dx, y + dy, z + dz), P(x + dx, y + dy, z), P(x, y + dy, z)])} fill={shade(color, -0.1)} />
      <polygon points={pts([P(x + dx, y, z + dz), P(x + dx, y + dy, z + dz), P(x + dx, y + dy, z), P(x + dx, y, z)])} fill={shade(color, -0.26)} />
      <polygon points={pts([P(x, y, z + dz), P(x + dx, y, z + dz), P(x + dx, y + dy, z + dz), P(x, y + dy, z + dz)])} fill={shade(color, 0.14)} stroke="rgba(255,255,255,0.3)" />
    </g>
  );
}
