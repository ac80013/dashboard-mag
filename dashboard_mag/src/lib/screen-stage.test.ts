import { afterEach, describe, expect, it } from "vitest";
import {
  fitStage,
  growStageToViewport,
  normalizeStage,
  pageGeometry,
  STAGE_GROW_MIN,
  STAGE_GROW_STEP,
  STAGE_MAX_HEIGHT,
  STAGE_MIN_ASPECT,
  STAGE_MIN_PAGE_SCALE,
  stageAllowedFor,
  stageFromViewport,
} from "./screen-stage";
import { getStageRuntime, px, setStageRuntime, toScreenRect, toStagePoint, toStageRect, vh, vw } from "./stage-runtime";

describe("tela di riferimento", () => {
  it("accetta solo misure sensate", () => {
    expect(normalizeStage({ w: 1280, h: 800 })).toEqual({ w: 1280, h: 800 });
    expect(normalizeStage({ w: 1279.6, h: 800.2 })).toEqual({ w: 1280, h: 800 });
    expect(normalizeStage({ w: 100, h: 800 })).toBeNull();
    expect(normalizeStage({ w: 1280 })).toBeNull();
    expect(normalizeStage(null)).toBeNull();
    expect(normalizeStage({ w: 99999, h: 800 })).toBeNull();
  });

  it("la tela è sempre orizzontale: una misura in verticale non è un riferimento", () => {
    expect(normalizeStage({ w: 800, h: 1280 })).toBeNull();
    expect(normalizeStage({ w: 1000, h: 1000 })).toBeNull();
  });

  it("si usa solo con lo schermo orizzontale e non piccolo", () => {
    expect(stageAllowedFor({ width: 1280, height: 800 })).toBe(true);
    expect(stageAllowedFor({ width: 800, height: 1280 })).toBe(false);
    expect(stageAllowedFor({ width: 390, height: 844 })).toBe(false);
    expect(stageAllowedFor({ width: 600, height: 300 })).toBe(false);
  });

  it("la tela di partenza è lo schermo su cui nasce", () => {
    expect(stageFromViewport({ width: 1664, height: 900 })).toEqual({ w: 1664, h: 900 });
    expect(stageFromViewport({ width: 390, height: 844 })).toBeNull();
    // Un tablet in verticale non dà una tela «in piedi»: aspetta di essere girato.
    expect(stageFromViewport({ width: 800, height: 1280 })).toBeNull();
  });

  it("stessa misura: scala 1 e nessuna fascia", () => {
    expect(fitStage({ width: 1280, height: 800 }, { w: 1280, h: 800 })).toEqual({
      active: true,
      width: 1280,
      height: 800,
      scale: 1,
      left: 0,
      top: 0,
    });
  });

  it("schermo più grande con le stesse proporzioni: tutto ingrandito, nessuna fascia", () => {
    const g = fitStage({ width: 1920, height: 1200 }, { w: 1280, h: 800 });
    expect(g.scale).toBeCloseTo(1.5, 5);
    expect(g.left).toBe(0);
    expect(g.top).toBe(0);
  });

  it("proporzioni diverse: la tela intera resta visibile, centrata in larghezza e attaccata in alto", () => {
    // 16:9 su una tela 16:10: limita l'altezza, fasce ai lati
    const g = fitStage({ width: 1920, height: 1080 }, { w: 1280, h: 800 });
    expect(g.scale).toBeCloseTo(1.35, 5);
    expect(g.top).toBe(0);
    expect(g.left).toBe(Math.round((1920 - 1280 * 1.35) / 2));
    // 16:10 su una tela 16:9: limita la larghezza, lo spazio che avanza resta sotto
    const h = fitStage({ width: 1280, height: 800 }, { w: 1920, h: 1080 });
    expect(h.scale).toBeCloseTo(1280 / 1920, 5);
    expect(h.left).toBe(0);
    expect(h.top).toBe(0);
  });

  it("senza tela o con lo schermo verticale resta spenta", () => {
    expect(fitStage({ width: 1280, height: 800 }, null).active).toBe(false);
    expect(fitStage({ width: 800, height: 1280 }, { w: 1280, h: 800 }).active).toBe(false);
  });
});

describe("misure per le card", () => {
  afterEach(() => setStageRuntime(null));

  it("tela spenta: nessuna conversione", () => {
    setStageRuntime(null);
    expect(getStageRuntime().active).toBe(false);
    expect(px(120)).toBe(120);
    expect(toStagePoint({ x: 10, y: 20 })).toEqual({ x: 10, y: 20 });
    expect(toStageRect({ left: 1, top: 2, width: 3, height: 4 })).toEqual({ left: 1, top: 2, width: 3, height: 4 });
  });

  it("tela accesa: la misura è quella della tela e le distanze si dividono per la scala", () => {
    setStageRuntime({ active: true, width: 1280, height: 800, scale: 1.5, left: 0, top: 0 });
    expect(vw()).toBe(1280);
    expect(vh()).toBe(800);
    expect(px(150)).toBe(100);
    expect(toStagePoint({ x: 300, y: 150 })).toEqual({ x: 200, y: 100 });
  });

  it("tela centrata: il punto tiene conto della fascia", () => {
    setStageRuntime({ active: true, width: 1000, height: 600, scale: 2, left: 100, top: 50 });
    expect(toStagePoint({ x: 300, y: 250 })).toEqual({ x: 100, y: 100 });
    expect(toStageRect({ left: 300, top: 250, width: 200, height: 100 })).toEqual({
      left: 100,
      top: 100,
      width: 100,
      height: 50,
    });
    expect(toScreenRect({ left: 100, top: 100, width: 100, height: 50 })).toEqual({
      left: 300,
      top: 250,
      width: 200,
      height: 100,
    });
  });
});

describe("pagine diverse dalla dashboard", () => {
  const stage = { w: 1280, h: 800 };

  it("seguono la tela finché la scala non è troppo piccola", () => {
    const monitor = fitStage({ width: 1920, height: 1080 }, stage);
    expect(pageGeometry(monitor, false)).toBe(monitor);
    const small = fitStage({ width: 1024, height: 600 }, stage); // 0,75
    expect(small.scale).toBeGreaterThanOrEqual(STAGE_MIN_PAGE_SCALE);
    expect(pageGeometry(small, false)).toBe(small);
  });

  it("telefono in orizzontale: stanze, musica, impostazioni restano come prima", () => {
    const phone = fitStage({ width: 844, height: 390 }, stage);
    expect(phone.active).toBe(true);
    expect(phone.scale).toBeLessThan(STAGE_MIN_PAGE_SCALE);
    expect(pageGeometry(phone, false).active).toBe(false);
  });

  it("la dashboard usa sempre la tela, anche piccola", () => {
    const phone = fitStage({ width: 844, height: 390 }, stage);
    expect(pageGeometry(phone, true)).toBe(phone);
  });

  it("senza tela non cambia niente", () => {
    const off = fitStage({ width: 390, height: 844 }, stage);
    expect(pageGeometry(off, false)).toBe(off);
  });
});

describe("tela più alta per un tablet", () => {
  const stage = { w: 1104, h: 633 };

  it("tablet 4:3: la tela si allunga fino in fondo, di multipli della griglia", () => {
    const grown = growStageToViewport({ width: 1024, height: 768 }, stage);
    expect(grown).toEqual({ w: 1104, h: 825 });
    expect(((grown?.h ?? 0) - stage.h) % STAGE_GROW_STEP).toBe(0);
  });

  it("tablet 16:10: la tela si allunga quanto basta e non di più", () => {
    const viewport = { width: 1280, height: 800 };
    const grown = growStageToViewport(viewport, stage);
    expect(grown).toEqual({ w: 1104, h: 681 });
    // Non esce dallo schermo: nessuna scala diversa, nessuna scorrimento.
    const g = fitStage(viewport, grown);
    expect(g.scale).toBeCloseTo(viewport.width / stage.w, 10);
    expect(g.height * g.scale).toBeLessThanOrEqual(viewport.height);
    // E il vuoto che resta è meno di un passo della griglia.
    expect(viewport.height - g.height * g.scale).toBeLessThan(STAGE_GROW_STEP * g.scale + 1e-9);
  });

  it("la larghezza non cambia mai e la scala sullo schermo che la chiede resta la stessa", () => {
    const viewport = { width: 1024, height: 768 };
    const before = fitStage(viewport, stage);
    const grown = growStageToViewport(viewport, stage);
    expect(grown?.w).toBe(stage.w);
    expect(fitStage(viewport, grown).scale).toBeCloseTo(before.scale, 10);
  });

  it("uno schermo più largo (16:9, monitor) non la accorcia e non la allunga", () => {
    expect(growStageToViewport({ width: 1920, height: 1080 }, stage)).toBeNull();
    expect(growStageToViewport({ width: 2560, height: 1080 }, stage)).toBeNull();
    // Stesse proporzioni della tela
    expect(growStageToViewport({ width: 1104, height: 633 }, stage)).toBeNull();
  });

  it("una differenza troppo piccola non la tocca", () => {
    // 650 - 633 = 17: un solo passo (16) < minimo
    expect(growStageToViewport({ width: 1104, height: 650 }, stage)).toBeNull();
    // Esattamente il minimo (2 passi) sì
    expect(STAGE_GROW_MIN).toBe(2 * STAGE_GROW_STEP);
    expect(growStageToViewport({ width: 1104, height: 665 }, stage)).toEqual({ w: 1104, h: 665 });
  });

  it("non diventa mai più alta di 4:3, anche se lo schermo è quasi quadrato", () => {
    const grown = growStageToViewport({ width: 1000, height: 950 }, stage);
    expect(grown).not.toBeNull();
    expect((grown?.w ?? 0) / (grown?.h ?? 1)).toBeGreaterThanOrEqual(STAGE_MIN_ASPECT - 1e-9);
    expect(grown).toEqual({ w: 1104, h: 825 });
  });

  it("non esce dal limite massimo", () => {
    const big = { w: 4096, h: 2000 };
    const grown = growStageToViewport({ width: 4096, height: 4000 }, big);
    expect(grown === null || grown.h <= STAGE_MAX_HEIGHT).toBe(true);
    expect(normalizeStage(grown)).toEqual(grown);
  });

  it("schermo verticale o piccolo come un telefono: niente", () => {
    expect(growStageToViewport({ width: 800, height: 1280 }, stage)).toBeNull();
    expect(growStageToViewport({ width: 600, height: 560 }, stage)).toBeNull();
  });

  it("ripetuta con lo stesso schermo non cresce più", () => {
    const viewport = { width: 1024, height: 768 };
    const once = growStageToViewport(viewport, stage);
    expect(once).not.toBeNull();
    expect(growStageToViewport(viewport, once!)).toBeNull();
  });

  it("una tela già più alta dello schermo non si accorcia", () => {
    expect(growStageToViewport({ width: 1280, height: 720 }, { w: 1104, h: 825 })).toBeNull();
  });

  it("il risultato è sempre una tela valida", () => {
    for (const [w, h] of [
      [1024, 768],
      [1180, 820],
      [1280, 800],
      [1366, 1024],
      [1600, 1200],
      [2000, 1500],
      [1024, 700],
    ]) {
      const grown = growStageToViewport({ width: w, height: h }, stage);
      if (grown) expect(normalizeStage(grown)).toEqual(grown);
    }
  });
});
