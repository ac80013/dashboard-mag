/**
 * Dashboard MAG — card per le Plance di Home Assistant.
 *
 * Fa da ponte tra una plancia e l'add-on: chiede a Home Assistant la sessione Ingress
 * (la stessa che crea quando apri l'add-on dal menu laterale), la salva nel cookie e
 * mostra la pagina dell'add-on a tutto schermo. Rinnova la sessione ogni minuto.
 *
 * Non salva dati e non usa permessi da amministratore. Viene copiata in /config/www
 * dall'add-on e registrata come risorsa Lovelace quando premi "Pubblica in Plance".
 *
 * Configurazione (la scrive l'add-on, non serve toccarla):
 *   type: custom:dashboard-mag-card
 *   entry: /api/hassio_ingress/<token>
 *   path: /dashboards/<id>
 *   slug: local_dashboard_mag
 */
(() => {
  if (customElements.get("dashboard-mag-card")) return;

  const REFRESH_MS = 60 * 1000;
  const COOKIE_PATH = "/api/hassio_ingress/";
  const DEFAULT_SLUG = "local_dashboard_mag";

  class DashboardMagCard extends HTMLElement {
    constructor() {
      super();
      this._config = null;
      this._hass = null;
      this._session = null;
      this._timer = null;
      this._starting = false;
      this._state = "idle";
      this._error = "";
      this.attachShadow({ mode: "open" });
      this._render();
    }

    setConfig(config) {
      if (!config || typeof config.entry !== "string" || !config.entry.startsWith("/api/hassio_ingress/")) {
        throw new Error("Dashboard MAG: indirizzo non valido. Premi di nuovo «Pubblica in Plance» nelle Impostazioni.");
      }
      const changed = !this._config || this._config.entry !== config.entry || this._config.path !== config.path;
      this._config = config;
      if (changed) {
        this._state = "idle";
        this._render();
        if (this._hass) this._start();
      }
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first && this._config) this._start();
    }

    getCardSize() {
      return 12;
    }

    getLayoutOptions() {
      return { grid_columns: 12, grid_rows: 12 };
    }

    connectedCallback() {
      if (this._hass && this._config && this._state === "idle") this._start();
      else if (this._state === "ready" && !this._timer) this._schedule();
    }

    disconnectedCallback() {
      this._stopTimer();
    }

    _stopTimer() {
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
    }

    _schedule() {
      this._stopTimer();
      this._timer = setInterval(() => this._refresh(), REFRESH_MS);
    }

    _setCookie(session) {
      const secure = location.protocol === "https:" ? ";Secure" : "";
      document.cookie = `ingress_session=${session};path=${COOKIE_PATH};SameSite=Strict${secure}`;
    }

    // Nome completo dell'add-on in Home Assistant (le app locali iniziano con "local_").
    _slug() {
      const fromConfig = this._config && typeof this._config.slug === "string" ? this._config.slug.trim() : "";
      return fromConfig || DEFAULT_SLUG;
    }

    // Home Assistant 2026.12 ha chiuso il vecchio comando "supervisor/api" agli utenti non
    // amministratori: ora la sessione si chiede con "supervisor/ingress/session" (consentito se
    // l'add-on ha panel_admin: false). Per le versioni più vecchie si prova ancora la via di prima.
    async _createSession() {
      const problems = [];
      try {
        const r = await this._hass.callWS({ type: "supervisor/ingress/session", slug: this._slug() });
        const session = r && (r.session || (r.data && r.data.session));
        if (session) return this._useSession(session);
        problems.push("WS nuovo: risposta senza sessione");
      } catch (err) {
        problems.push("WS nuovo: " + this._describe(err));
      }
      try {
        const r = await this._hass.callWS({ type: "supervisor/api", endpoint: "/ingress/session", method: "post" });
        const session = r && (r.session || (r.data && r.data.session));
        if (session) return this._useSession(session);
        problems.push("WS: risposta senza sessione");
      } catch (err) {
        problems.push("WS: " + this._describe(err));
      }
      try {
        const r = await this._hass.callApi("POST", "hassio/ingress/session");
        const session = r && ((r.data && r.data.session) || r.session);
        if (session) return this._useSession(session);
        problems.push("REST: risposta senza sessione");
      } catch (err) {
        problems.push("REST: " + this._describe(err));
      }
      throw new Error(problems.join(" | "));
    }

    _useSession(session) {
      this._session = session;
      this._setCookie(session);
    }

    _describe(err) {
      if (!err) return "errore sconosciuto";
      if (typeof err === "string") return err;
      const parts = [];
      if (err.code) parts.push(String(err.code));
      if (err.status_code) parts.push("HTTP " + err.status_code);
      const text = err.message || (err.body && (err.body.message || err.body)) || err.error;
      if (text) parts.push(typeof text === "string" ? text : JSON.stringify(text));
      if (parts.length) return parts.join(" ");
      try {
        return JSON.stringify(err);
      } catch (_e) {
        return "errore sconosciuto";
      }
    }

    async _start() {
      if (this._starting || !this._hass || !this._config) return;
      this._starting = true;
      this._state = "loading";
      this._error = "";
      this._render();
      try {
        await this._createSession();
        this._state = "ready";
        this._render();
        this._schedule();
      } catch (err) {
        this._state = "error";
        this._error = this._describe(err);
        this._render();
      } finally {
        this._starting = false;
      }
    }

    async _refresh() {
      if (!this._hass || !this._session) return;
      try {
        try {
          await this._hass.callWS({ type: "supervisor/ingress/validate_session", session: this._session });
        } catch (_newErr) {
          try {
            await this._hass.callWS({
              type: "supervisor/api",
              endpoint: "/ingress/validate_session",
              method: "post",
              data: { session: this._session },
            });
          } catch (_wsErr) {
            await this._hass.callApi("POST", "hassio/ingress/validate_session", { session: this._session });
          }
        }
        this._setCookie(this._session);
      } catch (_err) {
        try {
          await this._createSession();
        } catch (_err2) {
          // Riprova al prossimo giro: la pagina già aperta resta com'è.
        }
      }
    }

    _render() {
      const root = this.shadowRoot;
      if (!root) return;
      const style =
        ":host{display:block;width:100%}" +
        // Altezza: lo schermo meno la barra di Home Assistant e le fasce delle barre di Android (stato in alto,
        // navigazione in basso), che la pagina della plancia lascia libere: senza, il fondo finiva sotto lo schermo.
        ".frame{display:block;width:100%;border:0;box-sizing:border-box;background:transparent;" +
        "height:calc(100vh - var(--header-height,56px) - var(--safe-area-inset-top,0px) - var(--safe-area-inset-bottom,0px));" +
        "height:calc(100dvh - var(--header-height,56px) - var(--safe-area-inset-top,0px) - var(--safe-area-inset-bottom,0px))}" +
        ".msg{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;" +
        "min-height:50vh;padding:24px;text-align:center;color:var(--primary-text-color,#222);font-family:inherit}" +
        "button{cursor:pointer;border:0;border-radius:10px;padding:10px 18px;font:inherit;" +
        "background:var(--primary-color,#03a9f4);color:var(--text-primary-color,#fff)}";

      if (this._state === "ready" && this._config) {
        const src = this._config.entry.replace(/\/+$/, "") + (this._config.path || "/");
        const existing = root.querySelector("iframe");
        if (existing && existing.getAttribute("src") === src) return;
        root.innerHTML = `<style>${style}</style>`;
        const frame = document.createElement("iframe");
        frame.className = "frame";
        frame.setAttribute("src", src);
        frame.setAttribute("allow", "fullscreen; autoplay; camera; microphone; clipboard-write");
        frame.setAttribute("allowfullscreen", "");
        frame.setAttribute("title", "Dashboard MAG");
        root.appendChild(frame);
        return;
      }

      root.innerHTML = `<style>${style}</style>`;
      const box = document.createElement("div");
      box.className = "msg";
      const text = document.createElement("div");
      if (this._state === "error") {
        text.textContent = "Impossibile aprire Dashboard MAG. " + this._error;
        const retry = document.createElement("button");
        retry.textContent = "Riprova";
        retry.addEventListener("click", () => this._start());
        box.append(text, retry);
      } else {
        text.textContent = "Apro Dashboard MAG…";
        box.append(text);
      }
      root.appendChild(box);
    }
  }

  customElements.define("dashboard-mag-card", DashboardMagCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "dashboard-mag-card",
    name: "Dashboard MAG",
    description: "Mostra Dashboard MAG a tutto schermo dentro una plancia.",
  });
})();
