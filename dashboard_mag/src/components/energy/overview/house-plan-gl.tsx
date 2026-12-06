"use client";

import { useLowQuality3D } from "@/lib/device-settings";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Baby,
  Bath,
  BedDouble,
  Blinds,
  CarFront,
  ChefHat,
  DoorClosed,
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
} from "lucide-react";
import { buildFurniture, disposeFurnitureMaterials } from "@/components/energy/overview/house-plan-gl-furniture";
import {
  PLAN_COLS,
  PLAN_ROWS,
  furnitureFootprint,
  roomFurniture,
  roomLiveInfo,
  tryMoveRoom,
  updateFurniture,
  type HousePlan,
  type PlanRoom,
  type RoomKind,
  type RoomLive,
} from "@/lib/house-plan";
import { useEntityStateStore } from "@/stores/entity-state-store";

export type HousePlanGLProps = {
  plan: HousePlan;
  dark: boolean;
  editing?: boolean;
  selectedId?: string | null;
  selectedFurnitureId?: string | null;
  onSelect?: (id: string | null) => void;
  onSelectFurniture?: (roomId: string, furnitureId: string) => void;
  onChange?: (next: HousePlan) => void;
  onOpenRoom?: (room: PlanRoom) => void;
  /** Angolo di vista scelto muovendo la scena in modifica. */
  onCameraChange?: (cam: { az: number; el: number }) => void;
  onUnsupported?: () => void;
};

const WALL_H = 1.0;
const WALL_LOW = 0.14;
const WALL_T = 0.1;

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

const FLOOR: Record<RoomKind, { color: string; pattern: "wood" | "tile" | "grass" | "deck" | "concrete" }> = {
  cucina: { color: "#e9dcc6", pattern: "tile" },
  bagno: { color: "#cfe4ec", pattern: "tile" },
  living: { color: "#e2c79a", pattern: "wood" },
  camera: { color: "#d9cfe6", pattern: "wood" },
  cameretta: { color: "#f1d3da", pattern: "wood" },
  giardino: { color: "#9ccf7f", pattern: "grass" },
  balcone: { color: "#cfc7b8", pattern: "deck" },
  garage: { color: "#c3c8cf", pattern: "concrete" },
  lavanderia: { color: "#d5e7e1", pattern: "tile" },
  tecnico: { color: "#c9ceda", pattern: "concrete" },
  altro: { color: "#e6e6e6", pattern: "wood" },
};

export function webglSupported(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function floorTexture(kind: RoomKind, dark: boolean, w: number, h: number): THREE.CanvasTexture {
  const spec = FLOOR[kind];
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d")!;
  const base = new THREE.Color(spec.color);
  if (dark) base.multiplyScalar(0.62);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  const line = dark ? "rgba(255,255,255,0.07)" : "rgba(60,40,10,0.16)";
  const r = rand(kind.length * 97 + 13);
  if (spec.pattern === "wood") {
    const rows = 4;
    for (let i = 0; i < rows; i += 1) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${0.03 + r() * 0.05})`;
      ctx.fillRect(0, (i * size) / rows, size, size / rows);
      ctx.fillStyle = line;
      ctx.fillRect(0, (i * size) / rows, size, 2);
      const joint = r() * size;
      ctx.fillRect(joint, (i * size) / rows, 2, size / rows);
    }
  } else if (spec.pattern === "tile") {
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.12)";
    ctx.lineWidth = 3;
    for (const p of [0, size / 2]) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  } else if (spec.pattern === "grass") {
    for (let i = 0; i < 700; i += 1) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,40,0"},${0.05 + r() * 0.1})`;
      ctx.fillRect(r() * size, r() * size, 2 + r() * 3, 3 + r() * 5);
    }
  } else if (spec.pattern === "deck") {
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${0.04 + r() * 0.05})`;
      ctx.fillRect(0, (i * size) / 8, size, size / 8);
      ctx.fillStyle = line;
      ctx.fillRect(0, (i * size) / 8, size, 2);
    }
  } else {
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${0.03 + r() * 0.05})`;
      ctx.fillRect(r() * size, r() * size, 2, 2);
    }
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const tile = spec.pattern === "grass" ? 2 : 1;
  tex.repeat.set(w / tile, h / tile);
  tex.anisotropy = 4;
  return tex;
}

type Opening = { c: number; w: number; sill: number; top: number; kind: "window" | "door" };

type WallInfo = { group: THREE.Group; nx: number; nz: number; roomId: string; cx: number; cz: number; cut: boolean; interior: boolean; current: number };

type RoomObj = { group: THREE.Group; room: PlanRoom };

type Engine = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  content: THREE.Group;
  walls: WallInfo[];
  rooms: Map<string, RoomObj>;
  furniture: Map<string, THREE.Object3D>;
  pickables: THREE.Object3D[];
  disposables: { dispose: () => void }[];
  lights: { hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight };
  bounds: { x0: number; y0: number; x1: number; y1: number };
  baseDist: number;
  userMoved: boolean;
  frame: number;
  invalidate: () => void;
  dispose: () => void;
};

function disposeGroup(e: Engine) {
  for (const d of e.disposables) d.dispose();
  e.disposables = [];
  e.content.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
  e.content.clear();
  e.walls = [];
  e.rooms.clear();
  e.furniture.clear();
  e.pickables = [];
}

function wallGroup(
  len: number,
  H: number,
  openings: Opening[],
  mats: { wall: THREE.Material; cap: THREE.Material; glass: THREE.Material; door: THREE.Material },
  outSign: number,
  shutterClosed: number | null,
  track: (d: { dispose: () => void }) => void
): THREE.Group {
  const g = new THREE.Group();
  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, shadow = true) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const ops = [...openings].sort((a, b) => a.c - b.c);
  let cursor = 0;
  for (const o of ops) {
    const a = Math.max(0, o.c - o.w / 2);
    const b = Math.min(len, o.c + o.w / 2);
    if (a > cursor + 0.001) addBox(a - cursor, H, WALL_T, (cursor + a) / 2, 0, 0, mats.wall);
    if (o.sill > 0) addBox(b - a, o.sill, WALL_T, (a + b) / 2, 0, 0, mats.wall);
    if (o.top < H) addBox(b - a, H - o.top, WALL_T, (a + b) / 2, o.top, 0, mats.wall);
    if (o.kind === "window") {
      addBox(b - a, o.top - o.sill, 0.02, (a + b) / 2, o.sill, 0, mats.glass, false);
      // cornice
      addBox(b - a + 0.04, 0.03, WALL_T + 0.02, (a + b) / 2, o.sill - 0.015, 0, mats.cap, false);
      addBox(0.03, o.top - o.sill, 0.03, (a + b) / 2, o.sill, 0, mats.cap, false);
      if (shutterClosed != null && shutterClosed > 0.02) {
        const hh = (o.top - o.sill) * shutterClosed;
        addBox(b - a, hh, 0.035, (a + b) / 2, o.top - hh, outSign * 0.055, mats.door, true);
      }
    } else {
      addBox(b - a - 0.05, o.top - 0.02, 0.035, (a + b) / 2, 0, 0, mats.door, true);
    }
    cursor = b;
  }
  if (len > cursor + 0.001) addBox(len - cursor, H, WALL_T, (cursor + len) / 2, 0, 0, mats.wall);
  addBox(len + 0.02, 0.035, WALL_T + 0.025, len / 2, H, 0, mats.cap, false);
  void track;
  return g;
}

function liveKey(room: PlanRoom, live: RoomLive): string {
  return `${room.id}:${live.lit ? 1 : 0}:${live.covers ? `${live.covers.open}/${live.covers.total}` : "-"}:${live.mediaPlaying ? 1 : 0}`;
}

function buildContent(e: Engine, plan: HousePlan, dark: boolean, editing: boolean, selectedId: string | null, selectedFurnitureId: string | null, lives: Map<string, RoomLive>) {
  disposeGroup(e);
  const track = <T extends { dispose: () => void }>(d: T): T => {
    e.disposables.push(d);
    return d;
  };
  const rooms = plan.rooms;
  let x0 = -0.5;
  let y0 = -0.5;
  let x1 = PLAN_COLS + 0.5;
  let y1 = PLAN_ROWS + 0.5;
  if (!editing && rooms.length > 0) {
    x0 = Math.min(...rooms.map((r) => r.x)) - 0.5;
    y0 = Math.min(...rooms.map((r) => r.y)) - 0.5;
    x1 = Math.max(...rooms.map((r) => r.x + r.w)) + 0.5;
    y1 = Math.max(...rooms.map((r) => r.y + r.h)) + 0.5;
  }
  e.bounds = { x0, y0, x1, y1 };

  // luci generali
  e.lights.hemi.color.set(dark ? 0x8a9bd1 : 0xffffff);
  e.lights.hemi.groundColor.set(dark ? 0x1a1c26 : 0xc9cfbd);
  e.lights.hemi.intensity = dark ? 1.15 : 1.15;
  e.lights.sun.color.set(dark ? 0xaab8ff : 0xfff1dd);
  e.lights.sun.intensity = dark ? 0.9 : 2.1;
  const cx = (x0 + x1) / 2;
  const cz = (y0 + y1) / 2;
  const span = Math.max(x1 - x0, y1 - y0);
  e.lights.sun.position.set(cx + span * 0.55, span * 1.1, cz + span * 0.35);
  e.lights.sun.target.position.set(cx, 0, cz);
  const sc = e.lights.sun.shadow.camera;
  sc.left = -span * 0.8;
  sc.right = span * 0.8;
  sc.top = span * 0.8;
  sc.bottom = -span * 0.8;
  sc.near = 0.5;
  sc.far = span * 4;
  sc.updateProjectionMatrix();

  // terreno
  const groundMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x23262d : 0xe3e9dc, roughness: 1 }));
  const ground = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.4, 0.3, y1 - y0 + 0.4), groundMat);
  ground.position.set(cx, -0.27, cz);
  ground.receiveShadow = true;
  e.content.add(ground);
  const rimMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x15171c : 0xb9bfb0, roughness: 1 }));
  const rim = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.5, 0.12, y1 - y0 + 0.5), rimMat);
  rim.position.set(cx, -0.5, cz);
  e.content.add(rim);
  if (editing) {
    const pos: number[] = [];
    for (let i = 0; i <= PLAN_COLS; i += 1) pos.push(i, 0.003, 0, i, 0.003, PLAN_ROWS);
    for (let i = 0; i <= PLAN_ROWS; i += 1) pos.push(0, 0.003, i, PLAN_COLS, 0.003, i);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const grid = new THREE.LineSegments(geo, track(new THREE.LineBasicMaterial({ color: dark ? 0xffffff : 0x000000, transparent: true, opacity: dark ? 0.1 : 0.12 })));
    e.content.add(grid);
  }

  const wallMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x4a4e5a : 0xf3efe6, roughness: 0.9 }));
  const capMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x8b90a0 : 0xffffff, roughness: 0.6 }));
  const doorMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x5b4a3c : 0xb08968, roughness: 0.7 }));

  for (const room of rooms) {
    const live = lives.get(room.id)!;
    const outdoor = room.kind === "giardino" || room.kind === "balcone";
    const rg = new THREE.Group();
    rg.position.set(room.x, 0, room.y);
    e.content.add(rg);
    e.rooms.set(room.id, { group: rg, room });

    // pavimento
    const tex = track(floorTexture(room.kind, dark, room.w, room.h));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.75,
        emissive: live.lit ? new THREE.Color(0xffc766) : new THREE.Color(0x000000),
        emissiveIntensity: live.lit ? (dark ? 0.55 : 0.28) : 0,
      })
    );
    const floor = new THREE.Mesh(new THREE.BoxGeometry(room.w, 0.12, room.h), floorMat);
    floor.position.set(room.w / 2, -0.06, room.h / 2);
    floor.receiveShadow = true;
    floor.userData.roomId = room.id;
    rg.add(floor);
    e.pickables.push(floor);

    if (live.lit) {
      const pl = new THREE.PointLight(0xffd9a0, dark ? 7 : 3.2, Math.max(room.w, room.h) * 1.8, 1.6);
      pl.position.set(room.w / 2, 0.85, room.h / 2);
      rg.add(pl);
    }

    // selezione stanza
    if (editing && selectedId === room.id) {
      const hl = new THREE.Mesh(new THREE.PlaneGeometry(room.w, room.h), track(new THREE.MeshBasicMaterial({ color: 0x4700b5, transparent: true, opacity: 0.16, depthWrite: false })));
      hl.rotation.x = -Math.PI / 2;
      hl.position.set(room.w / 2, 0.012, room.h / 2);
      rg.add(hl);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(room.w, 0.02, room.h)), track(new THREE.LineBasicMaterial({ color: 0x4700b5 })));
      edges.position.set(room.w / 2, 0.02, room.h / 2);
      rg.add(edges);
    }

    // pareti
    const glass = track(
      new THREE.MeshStandardMaterial({
        color: live.lit ? 0xffe9a8 : dark ? 0x3a4a66 : 0xbfe0f5,
        roughness: 0.1,
        transparent: true,
        opacity: live.lit ? 0.85 : 0.5,
        emissive: live.lit ? new THREE.Color(0xffd27a) : new THREE.Color(0x000000),
        emissiveIntensity: live.lit ? 0.7 : 0,
      })
    );
    const shutter = live.covers ? 1 - (live.covers.total ? live.covers.open / live.covers.total : 1) : null;
    const mats = { wall: wallMat, cap: capMat, glass, door: doorMat };
    if (!outdoor) {
      const hasWin = room.kind !== "tecnico" && room.kind !== "garage";
      const north: Opening[] = [];
      if (hasWin && room.w >= 2) north.push({ c: room.w >= 4.5 ? room.w / 2 - 0.6 : room.w / 2, w: Math.min(1.0, room.w - 0.6), sill: 0.34, top: 0.78, kind: "window" });
      if (room.w >= 4.5 && room.kind !== "tecnico") north.push({ c: room.w - 0.75, w: 0.62, sill: 0, top: 0.8, kind: "door" });
      const west: Opening[] = [];
      if (hasWin && room.h >= 3) west.push({ c: room.h / 2, w: Math.min(1.0, room.h - 0.8), sill: 0.34, top: 0.78, kind: "window" });
      const east: Opening[] = [];
      if (room.h >= 3) east.push({ c: room.h - 0.8, w: 0.62, sill: 0, top: 0.8, kind: "door" });
      const defs: { id: string; len: number; ops: Opening[]; pos: [number, number]; rot: number; nx: number; nz: number; out: number }[] = [
        { id: "n", len: room.w, ops: north, pos: [0, WALL_T / 2], rot: 0, nx: 0, nz: -1, out: -1 },
        { id: "s", len: room.w, ops: [], pos: [0, room.h - WALL_T / 2], rot: 0, nx: 0, nz: 1, out: 1 },
        { id: "w", len: room.h, ops: west, pos: [WALL_T / 2, 0], rot: -Math.PI / 2, nx: -1, nz: 0, out: 1 },
        { id: "e", len: room.h, ops: east, pos: [room.w - WALL_T / 2, 0], rot: -Math.PI / 2, nx: 1, nz: 0, out: -1 },
      ];
      const touches = (id: string): boolean =>
        rooms.some((o) => {
          if (o.id === room.id) return false;
          const xo = o.x < room.x + room.w && room.x < o.x + o.w;
          const yo = o.y < room.y + room.h && room.y < o.y + o.h;
          if (id === "n") return o.y + o.h === room.y && xo;
          if (id === "s") return o.y === room.y + room.h && xo;
          if (id === "w") return o.x + o.w === room.x && yo;
          return o.x === room.x + room.w && yo;
        });
      for (const d of defs) {
        const wg = wallGroup(d.len, WALL_H, d.ops, mats, d.out, shutter, track);
        wg.position.set(d.pos[0], 0, d.pos[1]);
        wg.rotation.y = d.rot;
        wg.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.userData.roomId = room.id;
        });
        rg.add(wg);
        e.walls.push({ group: wg, nx: d.nx, nz: d.nz, roomId: room.id, cx: room.x + room.w / 2, cz: room.y + room.h / 2, cut: true, interior: touches(d.id), current: 1 });
        // in modifica le pareti non si toccano: contano solo pavimenti e mobili
        if (!editing) {
          wg.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) e.pickables.push(o);
          });
        }
      }
    } else if (room.kind === "balcone") {
      const railMat = track(new THREE.MeshStandardMaterial({ color: 0xcfd6df, roughness: 0.2, transparent: true, opacity: 0.55 }));
      const rail = (len: number, x: number, z: number, rot: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.32, 0.03), railMat);
        m.position.set(x, 0.16, z);
        m.rotation.y = rot;
        m.castShadow = true;
        rg.add(m);
        const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.05), capMat);
        top.position.set(x, 0.335, z);
        top.rotation.y = rot;
        rg.add(top);
      };
      rail(room.w, room.w / 2, room.h - 0.02, 0);
      rail(room.h, room.w - 0.02, room.h / 2, Math.PI / 2);
    }

    // mobili
    for (const f of roomFurniture(room)) {
      const fg = buildFurniture(f.type, { dark, lit: live.lit, mediaPlaying: live.mediaPlaying });
      fg.position.set(f.x, 0, f.y);
      fg.rotation.y = -f.rot * (Math.PI / 2);
      fg.userData.roomId = room.id;
      fg.userData.furnitureId = f.id;
      fg.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.userData.roomId = room.id;
          o.userData.furnitureId = f.id;
        }
      });
      rg.add(fg);
      e.furniture.set(`${room.id}/${f.id}`, fg);
      if (f.type !== "rug") e.pickables.push(fg);
      if (editing && selectedFurnitureId === f.id) {
        const { w, d } = furnitureFootprint(f);
        const hl = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, d + 0.12), track(new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.35, depthWrite: false })));
        hl.rotation.x = -Math.PI / 2;
        hl.position.set(f.x, 0.025, f.y);
        rg.add(hl);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.12, 0.02, d + 0.12)), track(new THREE.LineBasicMaterial({ color: 0xff8f00 })));
        edges.position.set(f.x, 0.03, f.y);
        rg.add(edges);
      }
    }
  }
}

function createEngine(container: HTMLElement, low: boolean): Engine {
  const renderer = new THREE.WebGLRenderer({ antialias: !low, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const el = renderer.domElement;
  el.style.display = "block";
  el.style.width = "100%";
  el.style.height = "100%";
  el.style.touchAction = "none";
  container.appendChild(el);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 300);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc9cfbd, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dd, 2);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const content = new THREE.Group();
  scene.add(content);

  const controls = new OrbitControls(camera, el);
  controls.enableDamping = false;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
  controls.minPolarAngle = THREE.MathUtils.degToRad(12);
  controls.screenSpacePanning = false;

  const e: Engine = {
    renderer,
    scene,
    camera,
    controls,
    content,
    walls: [],
    rooms: new Map(),
    furniture: new Map(),
    pickables: [],
    disposables: [],
    lights: { hemi, sun },
    bounds: { x0: 0, y0: 0, x1: 1, y1: 1 },
    baseDist: 10,
    userMoved: false,
    frame: 0,
    invalidate: () => undefined,
    dispose: () => undefined,
  };

  const tmp = new THREE.Vector3();
  const render = () => {
    e.frame = 0;
    let animating = false;
    for (const w of e.walls) {
      tmp.set(camera.position.x - w.cx, 0, camera.position.z - w.cz);
      const facing = tmp.x * w.nx + tmp.z * w.nz > 0.0;
      const target = w.cut && facing ? WALL_LOW / WALL_H : w.interior ? 0.55 : 1;
      const next = w.current + (target - w.current) * 0.35;
      w.current = Math.abs(next - target) < 0.01 ? target : next;
      if (w.current !== target) animating = true;
      w.group.scale.y = w.current;
    }
    renderer.render(scene, camera);
    if (animating) e.frame = requestAnimationFrame(render);
  };
  e.invalidate = () => {
    if (!e.frame) e.frame = requestAnimationFrame(render);
  };
  controls.addEventListener("change", e.invalidate);
  e.dispose = () => {
    if (e.frame) cancelAnimationFrame(e.frame);
    controls.dispose();
    disposeGroup(e);
    disposeFurnitureMaterials();
    sun.shadow.map?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    el.remove();
  };
  return e;
}

function placeCamera(e: Engine, az: number, el: number, scale: number, aspect: number, keepDist: boolean) {
  const { x0, y0, x1, y1 } = e.bounds;
  const cx = (x0 + x1) / 2;
  const cz = (y0 + y1) / 2;
  const r = 0.5 * Math.hypot(x1 - x0, y1 - y0) + 0.5;
  const fovV = THREE.MathUtils.degToRad(e.camera.fov);
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * aspect);
  const base = (r * 0.68) / Math.sin(Math.min(fovV, fovH) / 2);
  e.baseDist = base;
  const dist = keepDist ? e.camera.position.distanceTo(e.controls.target) : base / Math.max(0.2, scale);
  const a = THREE.MathUtils.degToRad(az);
  const p = THREE.MathUtils.degToRad(el);
  e.controls.target.set(cx, 0.2, cz);
  e.camera.position.set(cx + dist * Math.cos(p) * Math.sin(a), 0.2 + dist * Math.sin(p), cz + dist * Math.cos(p) * Math.cos(a));
  e.camera.aspect = aspect;
  e.camera.updateProjectionMatrix();
  e.controls.minDistance = base * 0.3;
  e.controls.maxDistance = base * 2.5;
  e.controls.update();
}

function RoomLabelHtml({ room, live, dark }: { room: PlanRoom; live: RoomLive; dark: boolean }): ReactNode {
  const Icon = KIND_ICONS[room.kind];
  const chips: { key: string; icon: typeof Zap; text: string; color: string }[] = [];
  const muted = dark ? "#c8cad2" : "#4E5D73";
  if (room.lights.length > 0) chips.push({ key: "l", icon: Lightbulb, text: room.lights.length > 1 ? `${live.lightsOn}/${room.lights.length}` : "", color: live.lit ? "#d99a00" : muted });
  if (live.powerText) chips.push({ key: "w", icon: Zap, text: live.powerText, color: muted });
  if (live.tempText) chips.push({ key: "t", icon: Thermometer, text: live.tempText, color: muted });
  if (live.humidityText) chips.push({ key: "h", icon: Droplets, text: live.humidityText, color: muted });
  if (live.climateMode) {
    const m = live.climateMode;
    if (m === "heat" || m === "heating") chips.push({ key: "c", icon: Flame, text: "", color: "#e0662c" });
    else if (m === "cool" || m === "cooling") chips.push({ key: "c", icon: Snowflake, text: "", color: "#2b8fd6" });
    else if (m !== "off") chips.push({ key: "c", icon: Fan, text: "", color: "#2b8fd6" });
  }
  if (live.covers) chips.push({ key: "v", icon: Blinds, text: live.covers.total === 1 ? (live.covers.open ? "aperta" : "chiusa") : `${live.covers.open}/${live.covers.total}`, color: muted });
  if (live.mediaPlaying) chips.push({ key: "m", icon: Music, text: "", color: "#7c3aed" });
  return (
    <div
      className="rounded-2xl border px-2.5 py-1 shadow-sm"
      style={{
        background: dark ? "rgba(24,24,30,0.82)" : "rgba(255,255,255,0.9)",
        borderColor: dark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.08)",
        color: dark ? "#f3f4f6" : "#1B2437",
        backdropFilter: "blur(6px)",
      }}
    >
      <div className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-bold leading-5">
        <Icon width={16} height={16} color={live.lit ? "#d99a00" : dark ? "#d4d4dc" : "#4b5563"} strokeWidth={2} />
        {room.name}
      </div>
      {chips.length > 0 ? (
        <div className="mt-0.5 flex max-w-[220px] flex-wrap justify-center gap-x-2.5 gap-y-0.5 text-[12px] font-semibold leading-4" style={{ color: dark ? "#d8dae2" : "#3b4a60" }}>
          {chips.map((c) => {
            const I = c.icon;
            return (
              <span key={c.key} className="inline-flex items-center gap-1 whitespace-nowrap">
                <I width={14} height={14} color={c.color} strokeWidth={2.2} fill={c.key === "l" && live.lit ? "#ffd54a" : "none"} />
                {c.text}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export default function HousePlanGL(props: HousePlanGLProps) {
  const { plan, dark, editing = false, selectedId = null, selectedFurnitureId = null } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [ready, setReady] = useState(false);
  const states = useEntityStateStore((s) => s.states);
  const lowQuality = useLowQuality3D();

  const lives = useMemo(() => {
    const m = new Map<string, RoomLive>();
    for (const r of plan.rooms) m.set(r.id, roomLiveInfo(r, states));
    return m;
  }, [plan.rooms, states]);
  const key = useMemo(() => plan.rooms.map((r) => liveKey(r, lives.get(r.id)!)).join("|"), [plan.rooms, lives]);

  // creazione del motore
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let engine: Engine;
    try {
      engine = createEngine(wrap, lowQuality);
    } catch {
      propsRef.current.onUnsupported?.();
      return;
    }
    engineRef.current = engine;
    (wrap as HTMLElement & { __engine?: Engine }).__engine = engine;
    setReady(true);

    const resize = () => {
      const w = wrap.clientWidth || 1;
      const h = wrap.clientHeight || 1;
      engine.renderer.setSize(w, h, false);
      engine.camera.aspect = w / h;
      engine.camera.updateProjectionMatrix();
      if (!engine.userMoved) {
        const cam = propsRef.current.plan.cam ?? { az: 45, el: 42 };
        placeCamera(engine, cam.az, cam.el, propsRef.current.plan.scale, w / h, false);
      }
      engine.invalidate();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    // interazione
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    type Drag =
      | { kind: "furniture"; roomId: string; id: string; offX: number; offZ: number; pending?: { x: number; y: number } }
      | { kind: "room"; roomId: string; startX: number; startY: number; p0x: number; p0z: number; pending?: { x: number; y: number } };
    let drag: Drag | null = null;
    let down: { x: number; y: number; t: number; roomId: string | null } | null = null;

    const setRay = (ev: PointerEvent) => {
      const r = engine.renderer.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, engine.camera);
    };
    const pick = (ev: PointerEvent): { roomId: string; furnitureId?: string } | null => {
      setRay(ev);
      const hits = ray.intersectObjects(engine.pickables, true);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        let roomId: string | undefined;
        let furnitureId: string | undefined;
        while (o) {
          if (o.userData.furnitureId && !furnitureId) furnitureId = o.userData.furnitureId as string;
          if (o.userData.roomId && !roomId) roomId = o.userData.roomId as string;
          o = o.parent;
        }
        if (roomId) return { roomId, furnitureId };
      }
      return null;
    };
    const floorPoint = (ev: PointerEvent): THREE.Vector3 | null => {
      setRay(ev);
      return ray.ray.intersectPlane(floorPlane, hitPoint) ? hitPoint.clone() : null;
    };

    const onDown = (ev: PointerEvent) => {
      const p = propsRef.current;
      down = { x: ev.clientX, y: ev.clientY, t: Date.now(), roomId: null };
      const hit = pick(ev);
      down.roomId = hit?.roomId ?? null;
      if (!p.editing) return;
      if (!hit) return; // sfondo: lascia girare la vista
      const room = p.plan.rooms.find((r) => r.id === hit.roomId);
      if (!room) return;
      engine.controls.enabled = false;
      const fp = floorPoint(ev);
      if (hit.furnitureId && fp) {
        const f = roomFurniture(room).find((x) => x.id === hit.furnitureId);
        if (f) {
          p.onSelect?.(room.id);
          p.onSelectFurniture?.(room.id, f.id);
          drag = { kind: "furniture", roomId: room.id, id: f.id, offX: room.x + f.x - fp.x, offZ: room.y + f.y - fp.z };
          return;
        }
      }
      p.onSelect?.(room.id);
      if (fp) drag = { kind: "room", roomId: room.id, startX: room.x, startY: room.y, p0x: fp.x, p0z: fp.z };
    };
    const onMove = (ev: PointerEvent) => {
      if (!drag) return;
      const p = propsRef.current;
      const fp = floorPoint(ev);
      if (!fp) return;
      const room = p.plan.rooms.find((r) => r.id === drag!.roomId);
      if (!room) return;
      if (drag.kind === "furniture") {
        const dg = drag;
        const obj = engine.furniture.get(`${room.id}/${dg.id}`);
        const f = roomFurniture(room).find((x) => x.id === dg.id);
        if (!obj || !f) return;
        const lx = Math.round((fp.x + drag.offX - room.x) * 4) / 4;
        const lz = Math.round((fp.z + drag.offZ - room.y) * 4) / 4;
        const { w, d } = furnitureFootprint(f);
        const cx = Math.min(Math.max(lx, w / 2), Math.max(w / 2, room.w - w / 2));
        const cz = Math.min(Math.max(lz, d / 2), Math.max(d / 2, room.h - d / 2));
        obj.position.set(cx, 0, cz);
        drag.pending = { x: cx, y: cz };
      } else {
        const dx = Math.round(fp.x - drag.p0x);
        const dy = Math.round(fp.z - drag.p0z);
        const nx = drag.startX + dx;
        const ny = drag.startY + dy;
        const test = tryMoveRoom(p.plan, room.id, { x: nx, y: ny });
        const moved = test.rooms.find((r) => r.id === room.id);
        const g = engine.rooms.get(room.id)?.group;
        if (g && moved) {
          g.position.set(moved.x, 0, moved.y);
          drag.pending = { x: moved.x, y: moved.y };
        }
      }
      engine.invalidate();
    };
    const onUp = (ev: PointerEvent) => {
      const p = propsRef.current;
      const moved = down ? Math.hypot(ev.clientX - down.x, ev.clientY - down.y) : 99;
      if (drag) {
        const d = drag;
        drag = null;
        if (d.pending) {
          if (d.kind === "furniture") p.onChange?.(updateFurniture(p.plan, d.roomId, d.id, { x: d.pending.x, y: d.pending.y }));
          else p.onChange?.(tryMoveRoom(p.plan, d.roomId, { x: d.pending.x, y: d.pending.y }));
        }
      } else if (down && moved < 6 && Date.now() - down.t < 700) {
        if (p.editing) {
          if (!down.roomId) p.onSelect?.(null);
        } else if (down.roomId) {
          const room = p.plan.rooms.find((r) => r.id === down!.roomId);
          if (room) p.onOpenRoom?.(room);
        }
      }
      down = null;
      engine.controls.enabled = Boolean(p.editing);
    };
    const el = engine.renderer.domElement;
    el.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    const onEnd = () => {
      engine.userMoved = true;
      const off = engine.camera.position.clone().sub(engine.controls.target);
      const az = (THREE.MathUtils.radToDeg(Math.atan2(off.x, off.z)) + 360) % 360;
      const elv = THREE.MathUtils.radToDeg(Math.asin(off.y / off.length()));
      propsRef.current.onCameraChange?.({ az: Math.round(az), el: Math.round(elv) });
    };
    engine.controls.addEventListener("end", onEnd);

    return () => {
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown, { capture: true } as EventListenerOptions);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      engine.dispose();
      engineRef.current = null;
      setReady(false);
    };
  }, [lowQuality]);

  // contenuto della scena
  useEffect(() => {
    const e = engineRef.current;
    if (!e || !ready) return;
    buildContent(e, plan, dark, editing, selectedId, selectedFurnitureId, lives);
    e.controls.enabled = editing;
    e.invalidate();
    // le etichette seguono la scena
    const upd = () => {
      const layer = labelsRef.current;
      const w = wrapRef.current;
      if (!layer || !w) return;
      const rect = { w: w.clientWidth, h: w.clientHeight };
      const v = new THREE.Vector3();
      for (const el of Array.from(layer.children) as HTMLElement[]) {
        const id = el.dataset.roomLabel;
        const ro = id ? e.rooms.get(id) : undefined;
        if (!ro) continue;
        v.set(ro.group.position.x + ro.room.w / 2, 0.55, ro.group.position.z + ro.room.h / 2).project(e.camera);
        const x = (v.x * 0.5 + 0.5) * rect.w;
        const y = (-v.y * 0.5 + 0.5) * rect.h;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(0.88)`;
        el.style.opacity = "1";
      }
    };
    const prevRender = e.invalidate;
    void prevRender;
    upd();
    const wrapUpd = () => upd();
    e.controls.addEventListener("change", wrapUpd);
    const ro2 = new ResizeObserver(wrapUpd);
    if (wrapRef.current) ro2.observe(wrapRef.current);
    const t = window.setTimeout(upd, 60);
    return () => {
      e.controls.removeEventListener("change", wrapUpd);
      ro2.disconnect();
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, plan.rooms, dark, editing, selectedId, selectedFurnitureId, key]);

  // inquadratura: solo quando cambiano dimensione, angolo salvato o ingombro della casa
  const boundsKey = editing ? "grid" : plan.rooms.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(";");
  useEffect(() => {
    const e = engineRef.current;
    if (!e || !ready) return;
    const w = wrapRef.current;
    const aspect = (w?.clientWidth || 1) / (w?.clientHeight || 1);
    let cam = plan.cam ?? { az: 45, el: 42 };
    if (e.userMoved && editing) {
      const off = e.camera.position.clone().sub(e.controls.target);
      cam = { az: (THREE.MathUtils.radToDeg(Math.atan2(off.x, off.z)) + 360) % 360, el: THREE.MathUtils.radToDeg(Math.asin(off.y / off.length())) };
    }
    placeCamera(e, cam.az, cam.el, plan.scale, aspect, false);
    e.invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, plan.scale, plan.cam?.az, plan.cam?.el, editing, boundsKey]);

  return (
    <div ref={wrapRef} data-house-plan-gl className="relative h-full w-full select-none overflow-hidden" style={{ touchAction: "none" }}>
      <div ref={labelsRef} className="pointer-events-none absolute inset-0">
        {plan.rooms.map((room) => (
          <div key={room.id} data-room-label={room.id} className="absolute left-0 top-0" style={{ opacity: 0 }}>
            <RoomLabelHtml room={room} live={lives.get(room.id)!} dark={dark} />
          </div>
        ))}
      </div>
    </div>
  );
}
