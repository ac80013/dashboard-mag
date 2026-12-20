/**
 * Barra di Home Assistant sopra la dashboard (titolo e pulsante del menu).
 *
 * Dentro l'app (e nel browser) la dashboard è un riquadro sotto una barra alta 40 px più la fascia di stato:
 * su un tablet orizzontale è spazio perso. Il riquadro è dello stesso sito di Home Assistant, quindi da qui si
 * può aggiungere una regola di stile alla pagina che lo contiene e nascondere la barra. A differenza dello
 * schermo intero, che Android e iOS tolgono appena l'app va in secondo piano, la barra resta nascosta.
 */

export const HA_CHROME_STYLE_ID = "dashboard-mag-ha-bar";
/** Regola messa nella card della plancia: altezza esatta del riquadro. */
export const HA_CARD_FIT_STYLE_ID = "dashboard-mag-card-fit";
/** Regola messa nella pagina della plancia: barra nascosta e il riquadro riprende il suo posto. */
export const HA_KIOSK_STYLE_ID = "dashboard-mag-ha-kiosk";

/**
 * Tolta la barra, il riquadro riprende tutta l'altezza e si occupa lui della fascia di stato (come senza barra).
 * `!important`: le regole di Home Assistant hanno la stessa forza e vengono dopo.
 */
export const HA_CHROME_CSS =
  ".header{display:none!important}.header+iframe{height:100%!important;padding-top:var(--safe-area-inset-top,0px)!important}";

/**
 * Plancia di Home Assistant con la card Dashboard MAG (è quella che apre l'app Companion sul tablet).
 * Qui la barra non è accanto al riquadro: sta nella pagina della plancia (`hui-root`), e la card dà al riquadro
 * l'altezza «tutto lo schermo meno 56 px», senza contare le fasce del sistema (barra di stato in alto e barra
 * di navigazione in basso) che l'app Companion fa passare sotto la pagina: il fondo della dashboard finiva sotto.
 * Con la barra nascosta la pagina lascia solo la fascia di stato in alto.
 */
export const HA_KIOSK_CSS =
  ".header{display:none!important}hui-view-container,hui-view-container.has-tab-bar{padding-top:var(--safe-area-inset-top,0px)!important}";

/**
 * Altezza esatta del riquadro nella card: schermo, meno la barra se c'è, meno le fasce del sistema.
 * La pagina della plancia riempie lo schermo con le stesse misure, quindi non resta niente sotto né fuori.
 */
export function haCardFitCss(barHidden: boolean): string {
  const bar = barHidden ? "" : " - var(--header-height,56px)";
  const insets = " - var(--safe-area-inset-top,0px) - var(--safe-area-inset-bottom,0px)";
  return (
    `.frame{box-sizing:border-box!important;height:calc(100vh${bar}${insets})!important;` +
    `height:calc(100dvh${bar}${insets})!important}`
  );
}

/** L'app «Home Assistant» per Android e per iOS si riconosce dal nome nello user agent. */
export function isCompanionApp(userAgent: string): boolean {
  return /\bHome ?Assistant\//i.test(userAgent);
}

/**
 * Cosa vale per «nascondi la barra di Home Assistant»: la scelta di questo dispositivo ("on"/"off") e, se non ne
 * è stata fatta una, sì dentro l'app di Home Assistant e no altrove (sul computer la barra serve per il menu).
 */
export function resolveHideHaBar(choice: string | null, userAgent: string): boolean {
  if (choice === "on") return true;
  if (choice === "off") return false;
  return isCompanionApp(userAgent);
}

export type HaPanel = { root: ShadowRoot; host: Element; frame: HTMLIFrameElement };

/**
 * La pagina di Home Assistant che contiene questa dashboard: la sua radice (shadow) con la barra e il riquadro.
 * Risponde null fuori da Home Assistant, con un sito diverso o se il riquadro non sta sotto una barra.
 * Il controllo è per struttura (la barra e il riquadro subito dopo), non per nome: se la struttura cambia non si tocca niente.
 */
export function findHaPanel(win: Window = window): HaPanel | null {
  try {
    const frame = win.frameElement as HTMLIFrameElement | null;
    if (!frame) return null;
    // `instanceof ShadowRoot` non funziona tra una pagina e il suo riquadro (sono due ambienti diversi): si guarda il tipo di nodo.
    const root = frame.getRootNode() as ShadowRoot;
    if (!root || root.nodeType !== 11 || !root.host) return null;
    const bar = root.querySelector(".header");
    if (!bar || bar.nextElementSibling !== frame) return null;
    return { root, host: root.host, frame };
  } catch {
    return null;
  }
}

export type HaCardPanel = {
  frame: HTMLIFrameElement;
  /** Radice della card: ci sta il riquadro. */
  frameRoot: ShadowRoot;
  card: Element;
  /** Radice della pagina della plancia (con la barra), se si trova. */
  pageRoot: ShadowRoot | null;
};

/**
 * La card Dashboard MAG di una plancia che contiene questa dashboard.
 * Risponde null fuori da una card (pagina aperta da sola, pannello dell'add-on): lì vale `findHaPanel`.
 */
export function findHaCard(win: Window = window): HaCardPanel | null {
  try {
    const frame = win.frameElement as HTMLIFrameElement | null;
    if (!frame) return null;
    const frameRoot = frame.getRootNode() as ShadowRoot;
    if (!frameRoot || frameRoot.nodeType !== 11 || !frameRoot.host) return null;
    const card = frameRoot.host;
    if (card.localName !== "dashboard-mag-card") return null;
    let pageRoot: ShadowRoot | null = null;
    let node: Element | null = card;
    for (let depth = 0; depth < 12 && node; depth += 1) {
      const root = node.getRootNode() as ShadowRoot;
      if (!root || root.nodeType !== 11 || !root.host) break;
      if (root.host.localName === "hui-root") {
        pageRoot = root;
        break;
      }
      node = root.host;
    }
    return { frame, frameRoot, card, pageRoot };
  } catch {
    return null;
  }
}

/** Mette (o aggiorna) una regola di stile con questo id nella radice; se `css` è null la toglie. */
function setRule(root: ShadowRoot, doc: Document, id: string, css: string | null): void {
  const existing = root.getElementById(id);
  if (css == null) {
    existing?.remove();
    return;
  }
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return;
  }
  const style = doc.createElement("style");
  style.id = id;
  style.textContent = css;
  root.appendChild(style);
}

/** Nasconde o rimostra la barra. Risponde true se ha trovato la pagina di Home Assistant. */
export function setHaBarHidden(hide: boolean, win: Window = window): boolean {
  const panel = findHaPanel(win);
  if (!panel) return setHaCardBarHidden(hide, win);
  try {
    const existing = panel.root.getElementById(HA_CHROME_STYLE_ID);
    if (hide) {
      if (!existing) {
        const style = win.document.createElement("style");
        style.id = HA_CHROME_STYLE_ID;
        style.textContent = HA_CHROME_CSS;
        panel.root.appendChild(style);
      }
    } else {
      existing?.remove();
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Plancia con la card: l'altezza del riquadro è sempre quella giusta; la barra si nasconde se richiesto.
 * Risponde true se ha trovato la card.
 */
function setHaCardBarHidden(hide: boolean, win: Window): boolean {
  const found = findHaCard(win);
  if (!found) return false;
  try {
    const doc = win.document;
    // Senza la pagina della plancia non si può togliere la barra: il riquadro lascia il suo posto.
    const hidden = hide && found.pageRoot != null;
    setRule(found.frameRoot, doc, HA_CARD_FIT_STYLE_ID, haCardFitCss(hidden));
    if (found.pageRoot) setRule(found.pageRoot, doc, HA_KIOSK_STYLE_ID, hidden ? HA_KIOSK_CSS : null);
    return true;
  } catch {
    return false;
  }
}

/** Apre il menu laterale di Home Assistant (quello che la barra nascosta apriva col suo pulsante). */
export function openHaMenu(win: Window = window): boolean {
  try {
    const target: Element | null = findHaPanel(win)?.host ?? (win.frameElement as Element | null);
    if (!target) return false;
    // L'evento si crea con l'ambiente di questa pagina: Home Assistant lo riceve da un'altra pagina senza problemi.
    const EventCtor = (win as unknown as { CustomEvent: typeof CustomEvent }).CustomEvent;
    target.dispatchEvent(new EventCtor("hass-toggle-menu", { bubbles: true, composed: true }));
    return true;
  } catch {
    return false;
  }
}

/** Dove Home Assistant ricorda, per questo browser, se la barra laterale è fissa, automatica o sempre nascosta. */
export const HA_DOCKED_SIDEBAR_KEY = "dockedSidebar";
/** Valore che aveva la barra laterale prima che la nascondesse la dashboard (vuoto = nessuna scelta): serve a rimetterla com'era. */
export const HA_SIDEBAR_PREV_KEY = "dashboard.haSidebarPrev";

function readDocked(win: Window): string | null {
  try {
    const hostWin = (win.frameElement as Element | null)?.ownerDocument?.defaultView ?? win;
    const raw = hostWin.localStorage.getItem(HA_DOCKED_SIDEBAR_KEY);
    if (raw == null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === "string" ? parsed : raw;
    } catch {
      return raw;
    }
  } catch {
    return null;
  }
}

/**
 * Barra laterale di Home Assistant (l'elenco delle pagine a sinistra): la nasconde per sempre, come
 * «Nascondi sempre la barra laterale» nel profilo di Home Assistant, e la rimette com'era se si torna indietro.
 * Non dipende dallo schermo intero, quindi resta nascosta anche quando Android lo toglie.
 * Se l'avevi già nascosta tu dal profilo non la tocca, né ora né dopo. Risponde true se ha trovato Home Assistant.
 */
export function setHaSidebarHidden(hide: boolean, win: Window = window): boolean {
  try {
    const target: Element | null = findHaPanel(win)?.host ?? findHaCard(win)?.card ?? null;
    if (!target) return false;
    const mine = win.localStorage;
    const send = (dock: string) => {
      // L'evento si crea con l'ambiente di questa pagina: Home Assistant lo riceve da un'altra pagina senza problemi.
      const EventCtor = (win as unknown as { CustomEvent: typeof CustomEvent }).CustomEvent;
      target.dispatchEvent(new EventCtor("hass-dock-sidebar", { bubbles: true, composed: true, detail: { dock } }));
    };
    const current = readDocked(win);
    const remembered = mine.getItem(HA_SIDEBAR_PREV_KEY);
    if (hide) {
      if (current === "always_hidden") return true;
      if (remembered == null) mine.setItem(HA_SIDEBAR_PREV_KEY, current ?? "");
      send("always_hidden");
      return true;
    }
    if (remembered == null) return true;
    // La si rimette com'era solo se è ancora come l'ha lasciata la dashboard.
    if (current === "always_hidden") send(remembered || "docked");
    mine.removeItem(HA_SIDEBAR_PREV_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Questa pagina sta dentro Home Assistant (pannello dell'add-on o card di una plancia)? */
export function insideHa(win: Window = window): boolean {
  return findHaPanel(win) != null || findHaCard(win) != null;
}
