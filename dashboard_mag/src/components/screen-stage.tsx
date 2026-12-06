"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { usePageBackground } from "@/components/page-background";
import { hidesDashboardWallpaper } from "@/lib/page-background-path";
import { fitStage, type StageGeometry, type StageSize, type Viewport } from "@/lib/screen-stage";
import { setStageRuntime } from "@/lib/stage-runtime";
import { isCompanionApp } from "@/lib/ha-chrome";
import { measureViewport, NO_INSETS, readInsets, sameViewport, type Insets } from "@/lib/viewport-measure";

/**
 * Tela di riferimento: intestazione, barra di navigazione e card vivono in una tela di misura fissa
 * che si adatta allo schermo in proporzione. Vedi lib/screen-stage.ts.
 */

type StageContextValue = {
  geometry: StageGeometry;
  /** Elemento della tela, dove la pagina delle card si aggancia. Null finché non c'è o se la tela è spenta. */
  root: HTMLElement | null;
};

const INACTIVE_GEOMETRY: StageGeometry = { active: false, width: 0, height: 0, scale: 1, left: 0, top: 0 };

const StageContext = createContext<StageContextValue>({ geometry: INACTIVE_GEOMETRY, root: null });

export function useStage(): StageContextValue {
  return useContext(StageContext);
}

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null };

/** Il riquadro di Home Assistant che contiene questa pagina (null se è aperta da sola o da un altro sito). */
function hostFrame(): Element | null {
  try {
    return window.frameElement;
  } catch {
    return null;
  }
}

/** Questa pagina è a schermo intero: l'ha chiesto lei (html) o il riquadro che la contiene. */
function pageIsFullscreen(frame: Element | null): boolean {
  const doc = document as FullscreenDocument;
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return true;
  try {
    return frame != null && frame.matches(":fullscreen");
  } catch {
    return false;
  }
}

let insetProbe: HTMLElement | null = null;

/** Fasce che questa pagina conosce già (`env(safe-area-inset-*)`), in pixel. */
function ownInsets(): Insets {
  try {
    if (!insetProbe || !insetProbe.isConnected) {
      const probe = document.createElement("div");
      probe.setAttribute("aria-hidden", "true");
      probe.style.cssText =
        "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
        "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
      document.body.appendChild(probe);
      insetProbe = probe;
    }
    const style = getComputedStyle(insetProbe);
    return readInsets((side) => style.getPropertyValue(`padding-${side}`));
  } catch {
    return NO_INSETS;
  }
}

/** Fasce di sistema (barre di stato e di navigazione) che conosce la pagina di Home Assistant che ci contiene. */
function hostInsets(frame: Element | null): Insets {
  try {
    const hostWindow = frame?.ownerDocument?.defaultView;
    if (!hostWindow) return NO_INSETS;
    const style = hostWindow.getComputedStyle(hostWindow.document.documentElement);
    return readInsets((side) => style.getPropertyValue(`--safe-area-inset-${side}`));
  } catch {
    return NO_INSETS;
  }
}

function readViewport(): Viewport {
  const frame = hostFrame();
  const embedded = frame != null;
  const fullscreen = embedded && pageIsFullscreen(frame);
  const zoom = window.visualViewport?.scale;
  return measureViewport({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    outerWidth: window.outerWidth,
    screenWidth: window.screen?.width,
    screenHeight: window.screen?.height,
    // Tablet e telefoni (app Android o schermo a tocco): sono loro che possono avere la finestra più alta dello schermo.
    clampToScreen: isCompanionApp(window.navigator.userAgent) || window.navigator.maxTouchPoints > 0,
    fullscreen,
    embedded,
    zoomed: typeof zoom === "number" && Math.abs(zoom - 1) > 0.02,
    ownInsets: fullscreen ? ownInsets() : undefined,
    hostInsets: fullscreen ? hostInsets(frame) : undefined,
  });
}

function typingInField(): boolean {
  const el = typeof document === "undefined" ? null : document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable === true;
}

/** Dopo un cambio di schermo intero la finestra può assestarsi più tardi: si rimisura qualche volta. */
const SETTLE_DELAYS_MS = [0, 120, 400, 900, 1800];

/**
 * Misura dello schermo (null finché non è stata letta: server e primo disegno).
 * La tastiera a schermo accorcia la finestra: mentre si scrive e la larghezza non cambia la misura resta quella.
 * Si rimisura anche quando cambia lo schermo intero (l'app Android a volte non manda «resize», o lo manda prima
 * che la finestra abbia la misura giusta) e quando il riquadro che contiene la pagina cambia misura.
 */
export function useScreenViewport(): Viewport | null {
  const [viewport, setViewport] = useState<Viewport | null>(null);

  useLayoutEffect(() => {
    setViewport(readViewport());
    let lastWidth = window.innerWidth;
    const update = () => {
      if (typingInField() && window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      const next = readViewport();
      setViewport((current) => (sameViewport(current, next) ? current : next));
    };
    let timers: number[] = [];
    const settle = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = SETTLE_DELAYS_MS.map((delay) => window.setTimeout(update, delay));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") settle();
    };

    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", settle);
    window.addEventListener("pageshow", settle);
    document.addEventListener("fullscreenchange", settle);
    document.addEventListener("webkitfullscreenchange", settle);
    document.addEventListener("visibilitychange", onVisible);
    window.visualViewport?.addEventListener("resize", update);
    // Anche la pagina di Home Assistant che ci contiene: se cambia lei lo schermo intero sentiamo anche noi.
    let hostDoc: Document | null = null;
    try {
      hostDoc = hostFrame()?.ownerDocument ?? null;
    } catch {
      hostDoc = null;
    }
    hostDoc?.addEventListener("fullscreenchange", settle);

    // Una finestra grande come lo schermo che segue la misura vera anche quando «resize» non arriva.
    let observer: ResizeObserver | null = null;
    let sentinel: HTMLElement | null = null;
    if (typeof ResizeObserver !== "undefined" && document.body) {
      sentinel = document.createElement("div");
      sentinel.setAttribute("aria-hidden", "true");
      sentinel.style.cssText = "position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1";
      document.body.appendChild(sentinel);
      observer = new ResizeObserver(() => update());
      observer.observe(sentinel);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", settle);
      window.removeEventListener("pageshow", settle);
      document.removeEventListener("fullscreenchange", settle);
      document.removeEventListener("webkitfullscreenchange", settle);
      document.removeEventListener("visibilitychange", onVisible);
      window.visualViewport?.removeEventListener("resize", update);
      hostDoc?.removeEventListener("fullscreenchange", settle);
      observer?.disconnect();
      sentinel?.remove();
    };
  }, []);

  return viewport;
}

/** Geometria della tela per questo schermo (spenta finché lo schermo non è stato letto). */
export function useStageGeometry(viewport: Viewport | null, stage: StageSize | null): StageGeometry {
  return useMemo(() => (viewport ? fitStage(viewport, stage) : INACTIVE_GEOMETRY), [viewport, stage]);
}

export function ScreenStage({
  geometry,
  hidden = false,
  children,
}: {
  geometry: StageGeometry;
  /** Non ancora la misura giusta (il server non ha risposto): si tiene nascosto per non far vedere un salto. */
  hidden?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const pageBackground = usePageBackground();
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const attachRoot = useCallback((node: HTMLDivElement | null) => setRoot(node), []);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // Prima del primo disegno la pagina (già in HTML dal server) può essere nascosta da uno script in testa
  // alla pagina, per non mostrarla un istante della misura sbagliata: qui si toglie il velo.
  useLayoutEffect(() => {
    document.documentElement.removeAttribute("data-stage-pending");
  }, []);

  // La tela resta la stessa cambiando pagina: la pagina nuova parte dall'inizio, come con la finestra.
  useEffect(() => {
    scrollerRef.current?.scrollTo?.(0, 0);
  }, [pathname]);

  // Le card leggono la misura e la scala da qui: va aggiornato prima che vengano disegnate.
  setStageRuntime(
    geometry.active
      ? {
          active: true,
          width: geometry.width,
          height: geometry.height,
          scale: geometry.scale,
          left: geometry.left,
          top: geometry.top,
        }
      : null
  );

  // Uscendo dalla pagina la tela non esiste più: le altre pagine misurano di nuovo lo schermo vero.
  useEffect(() => () => setStageRuntime(null), []);

  const value = useMemo<StageContextValue>(
    () => ({ geometry, root: geometry.active ? root : null }),
    [geometry, root]
  );

  // Fuori dalla tela (le fasce ai lati quando le proporzioni sono diverse) la velatura sulla foto di sfondo
  // deve coprire tutto lo schermo, come prima: la disegna la tela invece del guscio della pagina.
  const wash = geometry.active && Boolean(pageBackground) && !hidesDashboardWallpaper(pathname);

  return (
    <StageContext.Provider value={value}>
      <div
        ref={attachRoot}
        data-screen-stage
        data-stage-active={geometry.active ? "true" : "false"}
        className={geometry.active ? "screen-stage" : "contents"}
        style={
          geometry.active
            ? {
                left: geometry.left,
                top: geometry.top,
                width: geometry.width,
                height: geometry.height,
                transform: `scale(${geometry.scale})`,
                // Larghezza delle fasce ai lati, in pixel della tela: la barra in alto ci continua dentro.
                ["--stage-bleed-x" as string]: `${Math.max(0, geometry.left / geometry.scale)}px`,
                // 1% della tela: al posto di vh/vw nelle misure della pagina («var(--stage-vh, 1vh)»).
                ["--stage-vh" as string]: `${geometry.height / 100}px`,
                ["--stage-vw" as string]: `${geometry.width / 100}px`,
                ...(hidden ? { visibility: "hidden" as const } : null),
              }
            : hidden
              ? { visibility: "hidden" as const }
              : undefined
        }
      >
        <div ref={scrollerRef} data-stage-scroller className={geometry.active ? "screen-stage-scroller" : "contents"}>
          {children}
        </div>
      </div>
      {wash && typeof document !== "undefined"
        ? createPortal(
            <div aria-hidden className="pointer-events-none fixed inset-0 -z-[5] bg-white/50 dark:bg-black/50" />,
            document.body
          )
        : null}
    </StageContext.Provider>
  );
}

/** Disegna dentro la tela (stessa scala delle card) se è attiva, altrimenti sul corpo della pagina come prima. */
export function StagePortal({ children }: { children: React.ReactNode }) {
  const stage = useStage();
  if (typeof document === "undefined") return null;
  return createPortal(children, stage.root ?? document.body);
}
