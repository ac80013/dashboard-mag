# MAG Smart Home · App per Home Assistant

Repository delle app (add-on) di **MAG Smart Home** per Home Assistant.

## Dashboard MAG

Dashboard touch per Home Assistant, pensata per tablet a muro: stanze, luci, clima, musica, meteo, telecamere, salvaschermo, energia con piantina 3D e altro, senza scrivere YAML.

### Installazione

[![Aggiungi il repository al tuo Home Assistant.](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fac80013%2Fdashboard-mag)

Oppure a mano:

1. In Home Assistant vai su **Impostazioni → App → Store**.
2. Menu a tre puntini in alto a destra → **Repository**.
3. Incolla `https://github.com/ac80013/dashboard-mag` e premi **Aggiungi**.
4. Cerca **Dashboard MAG** nello store, premi **Installa** e poi **Avvia**.

La prima installazione compila l'app sul dispositivo e può richiedere diversi minuti (serve la connessione a internet). Gli aggiornamenti compaiono nell'elenco delle app quando esce una nuova versione.

**Requisiti:** Home Assistant OS o Supervised (serve il Supervisor), versione 2024.8 o successiva, processore `amd64` o `aarch64`.

### Documentazione

- [Guida e opzioni](dashboard_mag/DOCS.md)
- [Cosa è stato fatto](dashboard_mag/README.md)
- [Novità versione per versione](dashboard_mag/CHANGELOG.md)

## Origine e licenza

Dashboard MAG è una versione modificata di [Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant) di **Hidde van Brussel**, distribuita con la stessa licenza, **GNU General Public License v3** (vedi [LICENSE](LICENSE)). Le modifiche sono di MAG Smart Home e non sono opera né responsabilità dell'autore originale.
