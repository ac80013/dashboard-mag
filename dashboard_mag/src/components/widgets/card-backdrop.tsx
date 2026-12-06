"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useEntityStateStore } from "@/stores/entity-state-store";
import { withBasePath } from "@/lib/base-path";
import { backgroundHasImages, pickBackgroundUrl, type CardBackground } from "@/lib/card-background";
import { cardArtDef, cardArtKindFor, isCardArtKind, cardArtStateFor, pickCardArt, type CardArtLibrary } from "@/lib/card-art";
import { useCardArt } from "@/hooks/use-card-art";
import type { WidgetConfig } from "@/stores/onboarding-store";

function Backdrop({ widget, root }: { widget: WidgetConfig; root: HTMLElement }) {
  const bg = widget.background as CardBackground;
  const url = useEntityStateStore((s) => pickBackgroundUrl(bg, widget.entity_id, (id) => s.states[id]));
  const [radius, setRadius] = useState("24px");

  // Contrassegna la card: il CSS rende trasparente lo sfondo della card e, se serve, cambia il colore del testo.
  useLayoutEffect(() => {
    const content = root.firstElementChild as HTMLElement | null;
    if (!url) return;
    root.setAttribute("data-card-bg", bg.text ?? "auto");
    content?.setAttribute("data-card-bg-content", "");
    if (content) setRadius(getComputedStyle(content).borderRadius || "24px");
    return () => {
      root.removeAttribute("data-card-bg");
      content?.removeAttribute("data-card-bg-content");
    };
  }, [root, url, bg.text]);

  if (!url) return null;
  return createPortal(
    <div className="card-backdrop" style={{ borderRadius: radius }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={withBasePath(url)} alt="" draggable={false} style={{ objectFit: bg.fit === "contain" ? "contain" : "cover" }} />
      {(bg.dim ?? 0) > 0 ? <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${(bg.dim ?? 0) / 100})` }} /> : null}
    </div>,
    root
  );
}

/** Card che usano le immagini della libreria quando non hanno una loro immagine. */
const ART_CARD_TYPES = new Set(["light_card", "cover_card", "button_card", "climate_card", "climate_card_2"]);

/** Immagine «a tema» presa dalla libreria: stato della card → immagine, con il vetro disegnato qui dietro. */
function ArtBackdrop({ widget, root, library }: { widget: WidgetConfig; root: HTMLElement; library: CardArtLibrary }) {
  const entity = useEntityStateStore((s) => s.states[widget.entity_id]);
  const kind = cardArtKindFor({
    type: widget.type,
    entityId: widget.entity_id,
    title: widget.title,
    entity,
    choice: widget.art_kind,
  });
  const running = widget.type === "button_card" && entity?.state === "on";
  const url = kind ? pickCardArt(library, kind, cardArtStateFor(kind, entity, running)) : undefined;
  const fit = (kind && cardArtDef(kind)?.fit) || "cover";
  const [radius, setRadius] = useState("24px");
  const [extra, setExtra] = useState({ w: 0, h: 0 });

  // Se il contenuto della card è più grande del riquadro salvato (es. card quadrata bassa), il vetro lo segue:
  // la scritta resta dentro.
  useLayoutEffect(() => {
    const content = root.firstElementChild as HTMLElement | null;
    if (!url || !content || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const w = Math.max(0, content.scrollWidth - root.clientWidth);
      const h = Math.max(0, content.scrollHeight - root.clientHeight);
      setExtra((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    ro.observe(root);
    return () => ro.disconnect();
  }, [root, url]);

  useLayoutEffect(() => {
    const content = root.firstElementChild as HTMLElement | null;
    if (!url) return;
    root.setAttribute("data-card-bg", "auto");
    root.setAttribute("data-card-art", "");
    content?.setAttribute("data-card-bg-content", "");
    if (content) setRadius(getComputedStyle(content).borderRadius || "24px");
    return () => {
      root.removeAttribute("data-card-bg");
      root.removeAttribute("data-card-art");
      content?.removeAttribute("data-card-bg-content");
    };
  }, [root, url]);

  if (!url) return null;
  return createPortal(
    <div
      className="card-backdrop card-art glass-surface"
      style={{ borderRadius: radius, ...(extra.h || extra.w ? { right: -extra.w, bottom: -extra.h } : null) }}
      data-fit={fit}
      aria-hidden
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={withBasePath(url)} alt="" draggable={false} />
    </div>,
    root
  );
}

/**
 * Mette un'immagine dietro le card che ne hanno una (qualsiasi tipo di card).
 * Trova la card nella pagina dal suo identificativo o, per le card uniche (meteo, clima...), dal tipo.
 */
export function CardBackdropLayer({ widgets }: { widgets: readonly WidgetConfig[] }) {
  const library = useCardArt();
  const hasLibrary = Object.keys(library).length > 0;
  const artWins = useMemo(() => {
    const states = useEntityStateStore.getState().states;
    const ids = new Set<string>();
    if (!hasLibrary) return ids;
    for (const w of widgets) {
      if (!(ART_CARD_TYPES.has(w.type) || isCardArtKind(w.art_kind)) || w.art_kind === "none") continue;
      const kind = cardArtKindFor({ type: w.type, entityId: w.entity_id, title: w.title, entity: states[w.entity_id], choice: w.art_kind });
      if (kind && library[kind]) ids.add(w.id);
    }
    return ids;
  }, [widgets, library, hasLibrary]);
  const withImages = useMemo(
    () => widgets.filter((w) => backgroundHasImages(w.background as CardBackground | undefined) && !artWins.has(w.id)),
    [widgets, artWins]
  );
  const withArt = useMemo(() => widgets.filter((w) => artWins.has(w.id)), [widgets, artWins]);
  const targets = useMemo(() => [...withImages, ...withArt], [withImages, withArt]);
  const [roots, setRoots] = useState<Record<string, HTMLElement>>({});

  useLayoutEffect(() => {
    const scan = () => {
      const found: Record<string, HTMLElement> = {};
      for (const w of targets) {
        const el =
          document.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(w.id)}"]`) ??
          document.querySelector<HTMLElement>(`[data-card-type="${CSS.escape(w.type)}"]`);
        if (el) found[w.id] = el;
      }
      setRoots((prev) => {
        const keys = Object.keys(found);
        if (keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === found[k])) return prev;
        return found;
      });
    };
    scan();
    if (targets.length === 0 || typeof MutationObserver === "undefined") return;
    // Le card possono comparire dopo (o essere ricreate): si rilegge la pagina quando cambia.
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = window.setTimeout(() => {
        frame = 0;
        scan();
      }, 30);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (frame) window.clearTimeout(frame);
    };
  }, [targets]);

  return (
    <>
      {withImages.map((w) => (roots[w.id] ? <Backdrop key={w.id} widget={w} root={roots[w.id]} /> : null))}
      {withArt.map((w) => (roots[w.id] ? <ArtBackdrop key={w.id} widget={w} root={roots[w.id]} library={library} /> : null))}
    </>
  );
}
