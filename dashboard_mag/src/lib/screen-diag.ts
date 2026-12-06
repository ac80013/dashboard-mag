/**
 * Misure dello schermo per capire cosa succede dentro Home Assistant (tablet, app Android, schermo intero).
 *
 * Solo numeri: la finestra del riquadro, lo schermo, la pagina che lo contiene, le fasce delle barre di Android
 * e dove sta la tela. Vanno nel registro dell'add-on (riga «[screen-diag]») e non servono a nient'altro.
 * Si mandano solo da dentro un riquadro di Home Assistant: la pagina aperta da sola non manda niente.
 */

import { getStageRuntime } from "@/lib/stage-runtime";

type Pair = [number, number];

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : -1;
}

function pair(a: unknown, b: unknown): Pair {
  return [num(a), num(b)];
}

function rect(el: Element | null | undefined): number[] | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return [num(r.left), num(r.top), num(r.width), num(r.height)];
}

function cssPx(style: CSSStyleDeclaration | null, name: string): number {
  if (!style) return -1;
  const value = parseFloat(style.getPropertyValue(name));
  return Number.isFinite(value) ? value : -1;
}

type FullscreenDoc = Document & { webkitFullscreenElement?: Element | null };

/** Tutte le misure che servono, in un oggetto piccolo e senza dati personali. */
export function collectScreenDiag(reason: string, win: Window = window): Record<string, unknown> {
  const doc = win.document as FullscreenDoc;
  let frame: Element | null = null;
  try {
    frame = win.frameElement;
  } catch {
    frame = null;
  }
  let frameFullscreen = false;
  try {
    frameFullscreen = frame != null && frame.matches(":fullscreen");
  } catch {
    frameFullscreen = false;
  }

  const hostWin = (() => {
    try {
      return frame?.ownerDocument?.defaultView ?? null;
    } catch {
      return null;
    }
  })();
  let host: Record<string, unknown> | null = null;
  if (hostWin) {
    try {
      const hostDoc = hostWin.document as FullscreenDoc;
      const style = hostWin.getComputedStyle(hostDoc.documentElement);
      host = {
        win: pair(hostWin.innerWidth, hostWin.innerHeight),
        doc: pair(hostDoc.documentElement.clientHeight, hostDoc.documentElement.scrollHeight),
        fs: (hostDoc.fullscreenElement ?? hostDoc.webkitFullscreenElement)?.localName ?? null,
        inset: [
          cssPx(style, "--safe-area-inset-top"),
          cssPx(style, "--safe-area-inset-right"),
          cssPx(style, "--safe-area-inset-bottom"),
          cssPx(style, "--safe-area-inset-left"),
        ],
        header: cssPx(style, "--header-height"),
      };
    } catch {
      host = null;
    }
  }

  const vv = win.visualViewport;
  const stage = getStageRuntime();
  return {
    reason,
    at: new Date().toISOString(),
    ua: (win.navigator.userAgent || "").slice(0, 160),
    win: pair(win.innerWidth, win.innerHeight),
    outer: pair(win.outerWidth, win.outerHeight),
    screen: pair(win.screen?.width, win.screen?.height),
    avail: pair(win.screen?.availWidth, win.screen?.availHeight),
    dpr: num(win.devicePixelRatio),
    vv: vv ? [num(vv.width), num(vv.height), num(vv.scale), num(vv.offsetLeft), num(vv.offsetTop)] : null,
    fs: { doc: (doc.fullscreenElement ?? doc.webkitFullscreenElement) != null, frame: frameFullscreen },
    frame: rect(frame),
    host,
    stage: stage.active
      ? { size: pair(stage.width, stage.height), scale: num(stage.scale), left: num(stage.left), top: num(stage.top) }
      : null,
  };
}

/** Manda le misure all'add-on. Non fa nulla (e non dà errori) fuori da Home Assistant o se la rete non c'è. */
export function reportScreenDiag(reason: string, win: Window = window): void {
  try {
    if (!win.frameElement) return;
    const body = JSON.stringify(collectScreenDiag(reason, win));
    void win
      .fetch("/api/screen-diag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      })
      .catch(() => undefined);
  } catch {
    // Misure facoltative: mai un errore per questo.
  }
}
