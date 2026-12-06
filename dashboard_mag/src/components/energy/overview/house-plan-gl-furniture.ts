import * as THREE from "three";
import type { FurnitureType } from "@/lib/house-plan";

export type FurnitureOpts = { dark: boolean; lit: boolean; mediaPlaying: boolean };

const matCache = new Map<string, THREE.MeshStandardMaterial>();

/** Materiali condivisi (si liberano insieme alla scena). */
export function disposeFurnitureMaterials(): void {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

function mat(color: number, rough = 0.85, extra?: { metal?: number; opacity?: number; emissive?: number; emissiveIntensity?: number }): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${extra?.metal ?? 0}|${extra?.opacity ?? 1}|${extra?.emissive ?? 0}|${extra?.emissiveIntensity ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: extra?.metal ?? 0,
      transparent: (extra?.opacity ?? 1) < 1,
      opacity: extra?.opacity ?? 1,
      emissive: extra?.emissive ?? 0x000000,
      emissiveIntensity: extra?.emissiveIntensity ?? 0,
    });
    matCache.set(key, m);
  }
  return m;
}

function tint(color: number, dark: boolean): number {
  if (!dark) return color;
  const c = new THREE.Color(color);
  c.multiplyScalar(0.72);
  return c.getHex();
}

type Add = {
  box: (w: number, h: number, d: number, x: number, y: number, z: number, color: number, rough?: number, extra?: Parameters<typeof mat>[2]) => THREE.Mesh;
  cyl: (rt: number, rb: number, h: number, x: number, y: number, z: number, color: number, rough?: number, extra?: Parameters<typeof mat>[2]) => THREE.Mesh;
  sph: (r: number, x: number, y: number, z: number, color: number) => THREE.Mesh;
};

function adders(g: THREE.Group, dark: boolean): Add {
  const flag = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  return {
    box: (w, h, d, x, y, z, color, rough = 0.85, extra) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(extra?.emissive != null ? color : tint(color, dark), rough, extra));
      m.position.set(x, y + h / 2, z);
      return flag(m);
    },
    cyl: (rt, rb, h, x, y, z, color, rough = 0.8, extra) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 28), mat(tint(color, dark), rough, extra));
      m.position.set(x, y + h / 2, z);
      return flag(m);
    },
    sph: (r, x, y, z, color) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), mat(tint(color, dark), 0.9));
      m.position.set(x, y + r, z);
      return flag(m);
    },
  };
}

/**
 * Costruisce un mobile con il centro dell'ingombro in (0,0,0), appoggiato sul pavimento (y = 0).
 * Con rot = 0 il "davanti" guarda verso +z (cioè +y nella piantina).
 */
export function buildFurniture(type: FurnitureType, o: FurnitureOpts): THREE.Group {
  const g = new THREE.Group();
  const { box, cyl, sph } = adders(g, o.dark);

  switch (type) {
    case "sofa": {
      box(2.2, 0.26, 0.95, 0, 0.04, 0, 0x8f96a6);
      box(2.2, 0.5, 0.25, 0, 0.26, -0.36, 0x7c8394);
      box(0.22, 0.24, 0.72, -1.0, 0.26, 0.1, 0x7c8394);
      box(0.22, 0.24, 0.72, 1.0, 0.26, 0.1, 0x7c8394);
      for (const x of [-0.6, 0, 0.6]) {
        box(0.58, 0.13, 0.6, x, 0.3, 0.1, 0xa3abbb);
        box(0.56, 0.3, 0.14, x, 0.32, -0.22, 0x969eb0);
      }
      for (const x of [-0.95, 0.95]) box(0.06, 0.06, 0.06, x, 0, 0.4, 0x3b3f4a);
      break;
    }
    case "armchair": {
      box(0.9, 0.26, 0.9, 0, 0.04, 0, 0xb9a083);
      box(0.9, 0.45, 0.2, 0, 0.26, -0.35, 0xa88e70);
      box(0.17, 0.22, 0.6, -0.36, 0.26, 0.1, 0xa88e70);
      box(0.17, 0.22, 0.6, 0.36, 0.26, 0.1, 0xa88e70);
      box(0.52, 0.12, 0.55, 0, 0.3, 0.08, 0xc7b093);
      break;
    }
    case "tv": {
      box(1.6, 0.28, 0.4, 0, 0, 0, 0x5b4a3c);
      box(1.2, 0.68, 0.05, 0, 0.32, 0.02, 0x111318, 0.3, o.mediaPlaying ? { emissive: 0x4aa8ff, emissiveIntensity: 0.9 } : undefined);
      box(0.3, 0.05, 0.16, 0, 0.28, 0, 0x22252d);
      break;
    }
    case "coffee_table": {
      box(1.0, 0.04, 0.6, 0, 0.26, 0, 0xcfe8f2, 0.2, { opacity: 0.7 });
      box(0.96, 0.03, 0.56, 0, 0.14, 0, 0xa97d52);
      for (const [x, z] of [[-0.44, -0.24], [0.44, -0.24], [-0.44, 0.24], [0.44, 0.24]] as const) box(0.04, 0.26, 0.04, x, 0, z, 0x7a5a3a);
      cyl(0.08, 0.06, 0.1, 0.2, 0.3, 0.05, 0xe8d9c0);
      break;
    }
    case "dining_table": {
      box(1.5, 0.05, 0.9, 0, 0.42, 0, 0xc19a6b);
      for (const [x, z] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 0.38], [0.68, 0.38]] as const) box(0.06, 0.42, 0.06, x, 0, z, 0x8b6a45);
      cyl(0.09, 0.07, 0.12, 0, 0.47, 0, 0xf3f1ec);
      break;
    }
    case "chair": {
      box(0.4, 0.04, 0.4, 0, 0.24, 0, 0xb08a5c);
      box(0.4, 0.34, 0.04, 0, 0.28, -0.18, 0xa07c50);
      for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]] as const) box(0.04, 0.24, 0.04, x, 0, z, 0x7a5a3a);
      break;
    }
    case "bed_double":
    case "bed_single": {
      const dbl = type === "bed_double";
      const w = dbl ? 1.7 : 1.0;
      const d = dbl ? 2.1 : 1.9;
      box(w, 0.2, d, 0, 0.05, 0, dbl ? 0x8b6f55 : 0xd889a0);
      box(w - 0.1, 0.2, d - 0.15, 0, 0.22, 0.04, dbl ? 0xf3f0fa : 0xfff3f6);
      box(w, 0.62, 0.1, 0, 0.05, -d / 2 + 0.05, dbl ? 0x6d5440 : 0xe3a3b4);
      box(w - 0.08, 0.06, d * 0.52, 0, 0.4, d * 0.2, dbl ? 0x7a64b5 : 0x7aa7e0);
      const px = dbl ? 0.4 : 0;
      for (const x of dbl ? [-px, px] : [0]) box(dbl ? 0.62 : 0.6, 0.12, 0.38, x, 0.4, -d / 2 + 0.38, 0xffffff);
      break;
    }
    case "nightstand": {
      box(0.4, 0.34, 0.4, 0, 0, 0, 0xb9a088);
      box(0.34, 0.04, 0.02, 0, 0.18, 0.2, 0x7a5a3a);
      cyl(0.03, 0.03, 0.18, 0, 0.34, 0, 0x3b3f4a);
      cyl(0.1, 0.13, 0.13, 0, 0.5, 0, 0xf3e2b3, 0.9, o.lit ? { emissive: 0xffd88a, emissiveIntensity: 0.9 } : undefined);
      break;
    }
    case "wardrobe": {
      box(1.6, 0.95, 0.6, 0, 0, 0, 0xc9b08f);
      for (const x of [-0.4, 0.4]) box(0.78, 0.86, 0.02, x, 0.05, 0.3, 0xd6c0a0);
      for (const x of [-0.06, 0.06]) box(0.02, 0.2, 0.03, x, 0.45, 0.32, 0x6b5a45);
      break;
    }
    case "desk": {
      box(1.2, 0.04, 0.6, 0, 0.4, 0, 0xc9a574);
      box(0.04, 0.4, 0.55, -0.56, 0, 0, 0xa98b5f);
      box(0.04, 0.4, 0.55, 0.56, 0, 0, 0xa98b5f);
      box(0.42, 0.26, 0.03, 0, 0.5, -0.15, 0x161922);
      box(0.1, 0.1, 0.1, 0, 0.44, -0.15, 0x2a2e38);
      box(0.3, 0.015, 0.12, 0, 0.44, 0.1, 0x2d313b);
      break;
    }
    case "bookcase": {
      box(1.2, 0.9, 0.35, 0, 0, 0, 0xa97d52);
      const colors = [0xc2575b, 0x4f7cc0, 0x6aa356, 0xe0b04a, 0x7c5ac0];
      for (let r = 0; r < 3; r += 1) {
        for (let i = 0; i < 7; i += 1) box(0.1, 0.2, 0.22, -0.5 + i * 0.16, 0.08 + r * 0.29, 0.07, colors[(i + r) % colors.length]);
      }
      break;
    }
    case "rug": {
      box(2.2, 0.02, 1.5, 0, 0, 0, 0xb4846a, 0.95);
      box(2.0, 0.025, 1.3, 0, 0, 0, 0xdcbb9d, 0.95);
      break;
    }
    case "plant": {
      cyl(0.16, 0.12, 0.22, 0, 0, 0, 0xb0714a);
      sph(0.22, 0, 0.18, 0, 0x5aa646);
      sph(0.16, 0.1, 0.38, -0.04, 0x6cb653);
      sph(0.14, -0.1, 0.34, 0.05, 0x4f9a3f);
      break;
    }
    case "lamp": {
      cyl(0.13, 0.13, 0.03, 0, 0, 0, 0x3b3f4a);
      cyl(0.02, 0.02, 0.8, 0, 0.03, 0, 0x4b4f58);
      cyl(0.1, 0.18, 0.22, 0, 0.8, 0, 0xf3e2b3, 0.9, o.lit ? { emissive: 0xffd88a, emissiveIntensity: 1 } : undefined);
      break;
    }
    case "counter": {
      box(2.4, 0.5, 0.65, 0, 0, 0, 0xc7cbd3);
      box(2.42, 0.05, 0.67, 0, 0.5, 0, 0xe9ebef, 0.4);
      box(0.6, 0.02, 0.4, -0.5, 0.54, 0, 0x7b8494, 0.3, { metal: 0.6 });
      cyl(0.02, 0.02, 0.2, -0.5, 0.55, -0.22, 0xa3a9b5, 0.3, { metal: 0.7 });
      for (const [x, z] of [[0.6, -0.1], [0.9, -0.1], [0.6, 0.12], [0.9, 0.12]] as const) cyl(0.09, 0.09, 0.012, x, 0.55, z, 0x1f2937, 0.4);
      for (const x of [-0.8, 0, 0.8]) box(0.7, 0.4, 0.02, x, 0.05, 0.33, 0xd3d7de);
      break;
    }
    case "fridge": {
      box(0.65, 0.95, 0.65, 0, 0, 0, 0xe4e7ec, 0.35, { metal: 0.3 });
      box(0.6, 0.01, 0.01, 0, 0.55, 0.33, 0x8b93a0);
      box(0.03, 0.28, 0.04, -0.22, 0.6, 0.34, 0x9aa1ad, 0.3, { metal: 0.6 });
      box(0.03, 0.2, 0.04, -0.22, 0.28, 0.34, 0x9aa1ad, 0.3, { metal: 0.6 });
      break;
    }
    case "island": {
      box(1.8, 0.5, 0.8, 0, 0, 0, 0xd8c19c);
      box(1.86, 0.05, 0.86, 0, 0.5, 0, 0xf1e6d2, 0.5);
      for (const x of [-0.5, 0.5]) {
        cyl(0.14, 0.14, 0.04, x, 0.33, 0.62, 0x8b5e3c);
        cyl(0.03, 0.03, 0.33, x, 0, 0.62, 0x4b4f58);
      }
      break;
    }
    case "bathtub": {
      box(1.7, 0.4, 0.8, 0, 0, 0, 0xf6fafc, 0.3);
      box(1.5, 0.02, 0.62, 0, 0.39, 0, 0x9fd3ea, 0.1, { opacity: 0.85 });
      cyl(0.025, 0.025, 0.2, -0.7, 0.4, 0, 0xb8bfca, 0.3, { metal: 0.7 });
      break;
    }
    case "shower": {
      box(0.9, 0.06, 0.9, 0, 0, 0, 0xe9eef2, 0.4);
      box(0.9, 0.9, 0.02, 0, 0.06, 0.44, 0xcfeaf7, 0.1, { opacity: 0.35 });
      box(0.02, 0.9, 0.9, 0.44, 0.06, 0, 0xcfeaf7, 0.1, { opacity: 0.35 });
      cyl(0.02, 0.02, 0.9, -0.38, 0.06, -0.38, 0xb8bfca, 0.3, { metal: 0.7 });
      cyl(0.1, 0.1, 0.02, -0.3, 0.92, -0.3, 0xb8bfca, 0.3, { metal: 0.7 });
      break;
    }
    case "toilet": {
      box(0.38, 0.3, 0.46, 0, 0, 0.08, 0xffffff, 0.3);
      box(0.4, 0.34, 0.18, 0, 0, -0.26, 0xf1f4f7, 0.3);
      box(0.34, 0.03, 0.4, 0, 0.3, 0.08, 0xe9eef2, 0.3);
      break;
    }
    case "vanity": {
      box(0.7, 0.42, 0.5, 0, 0, 0, 0xd8c19c);
      cyl(0.17, 0.14, 0.05, 0, 0.42, 0.02, 0xffffff, 0.2);
      cyl(0.015, 0.015, 0.12, 0, 0.45, -0.14, 0xb8bfca, 0.3, { metal: 0.7 });
      box(0.6, 0.42, 0.02, 0, 0.55, -0.24, 0xcfe3ee, 0.1, { metal: 0.6 });
      break;
    }
    case "washer": {
      box(0.65, 0.8, 0.65, 0, 0, 0, 0xf1f4f8, 0.35);
      const door = cyl(0.21, 0.21, 0.04, 0, 0.35, 0.33, 0x9fb8d6, 0.1, { opacity: 0.85 });
      door.rotation.x = Math.PI / 2;
      box(0.5, 0.08, 0.02, 0, 0.66, 0.33, 0xcfd6df);
      break;
    }
    case "car": {
      box(1.1, 0.3, 2.4, 0, 0.14, 0, 0x4f72a8, 0.35, { metal: 0.45 });
      box(0.96, 0.3, 1.2, 0, 0.44, -0.2, 0xa9c2e0, 0.15, { opacity: 0.9 });
      box(0.98, 0.04, 1.15, 0, 0.74, -0.2, 0x4f72a8, 0.35, { metal: 0.45 });
      for (const [x, z] of [[-0.55, -0.75], [0.55, -0.75], [-0.55, 0.75], [0.55, 0.75]] as const) {
        const w = cyl(0.19, 0.19, 0.14, x, 0, z, 0x1f2430, 0.7);
        w.rotation.z = Math.PI / 2;
        w.position.y = 0.19;
      }
      for (const x of [-0.38, 0.38]) {
        box(0.2, 0.08, 0.04, x, 0.3, 1.2, 0xfff3c4, 0.3, { emissive: 0xffe9a0, emissiveIntensity: 0.6 });
        box(0.2, 0.08, 0.04, x, 0.3, -1.2, 0xc02626, 0.3, { emissive: 0x991b1b, emissiveIntensity: 0.4 });
      }
      break;
    }
    case "shelf": {
      for (const x of [-0.78, 0.78]) box(0.04, 0.9, 0.4, x, 0, 0, 0x9aa3b2);
      for (const y of [0.1, 0.45, 0.8]) box(1.6, 0.04, 0.4, 0, y, 0, 0x9aa3b2);
      box(0.4, 0.28, 0.3, -0.4, 0.14, 0, 0xc2925b);
      box(0.3, 0.22, 0.3, 0.2, 0.14, 0, 0x7ba66a);
      box(0.5, 0.25, 0.3, 0.1, 0.49, 0, 0xc2925b);
      break;
    }
    case "tree": {
      cyl(0.07, 0.1, 0.55, 0, 0, 0, 0x8b5e3c);
      sph(0.42, 0, 0.45, 0, 0x3f8a37);
      sph(0.3, -0.12, 0.85, -0.05, 0x59a84a);
      sph(0.25, 0.14, 0.78, 0.08, 0x6cbd58);
      break;
    }
    case "bush": {
      sph(0.26, 0, 0, 0, 0x4f9a3f);
      sph(0.2, 0.18, 0, 0.1, 0x62ae52);
      sph(0.18, -0.16, 0, -0.08, 0x58a448);
      break;
    }
    case "pond": {
      const water = cyl(0.7, 0.7, 0.04, 0, 0, 0, 0x7fc4e6, 0.05, { opacity: 0.9, metal: 0.2 });
      water.scale.z = 0.75;
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const s = sph(0.07, Math.cos(a) * 0.74, 0, Math.sin(a) * 0.74 * 0.75, 0xcfc8b8);
        s.scale.y = 0.6;
      }
      break;
    }
    case "patio_table": {
      cyl(0.4, 0.4, 0.03, 0, 0.38, 0, 0xc19a6b);
      cyl(0.03, 0.03, 0.38, 0, 0, 0, 0x4b5563);
      cyl(0.16, 0.16, 0.02, 0, 0, 0, 0x4b5563);
      break;
    }
    case "boiler": {
      cyl(0.26, 0.26, 0.9, 0, 0, 0, 0xd8dce2, 0.35, { metal: 0.3 });
      cyl(0.27, 0.27, 0.04, 0, 0.9, 0, 0xaeb4bf, 0.35, { metal: 0.4 });
      cyl(0.03, 0.03, 0.18, 0.12, 0.94, 0, 0xb87333, 0.4, { metal: 0.7 });
      break;
    }
    case "rack": {
      box(0.6, 0.95, 1.0, 0, 0, 0, 0x8f97a5, 0.5, { metal: 0.3 });
      for (let i = 0; i < 4; i += 1) box(0.02, 0.05, 0.05, 0.31, 0.7 - i * 0.14, -0.3 + (i % 2) * 0.1, i === 2 ? 0xf59e0b : 0x34d399, 0.3, { emissive: i === 2 ? 0xf59e0b : 0x34d399, emissiveIntensity: 1.2 });
      box(0.02, 0.3, 0.7, 0.31, 0.1, 0, 0x6b7280);
      break;
    }
  }
  return g;
}
