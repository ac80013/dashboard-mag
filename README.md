# Dashboard MAG

**La tua casa su un tablet, con un tocco.** Dashboard gratuita e open source per Home Assistant, tutta in italiano, senza scrivere YAML.

> **English:** Dashboard MAG is a free, open source touch dashboard for Home Assistant, made for wall tablets. The interface is currently in Italian only. Want it in English? [Open an issue](https://github.com/ac80013/dashboard-mag/issues) and let us know.

![Dashboard MAG: luci, tapparelle, clima e musica in una sola schermata](docs/immagini/home.webp)

[![Aggiungi il repository al tuo Home Assistant.](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fac80013%2Fdashboard-mag)

## Installala in 3 passi

1. Premi il pulsante blu qui sopra e conferma **Aggiungi**.
2. Nello store delle app cerca **Dashboard MAG** e premi **Installa**.
3. Premi **Avvia**, poi aprila dal menu laterale.

La prima installazione può richiedere diversi minuti: l'app si prepara sul tuo dispositivo e serve internet. Si collega da sola a Home Assistant.

**Cosa serve:** Home Assistant OS o Supervised, versione 2024.8 o successiva, processore `amd64` o `aarch64`.

<details>
<summary>Il pulsante non funziona? Fallo a mano</summary>

1. In Home Assistant vai su **Impostazioni → App → Store**.
2. Menu a tre puntini in alto a destra → **Repository**.
3. Incolla `https://github.com/ac80013/dashboard-mag` e premi **Aggiungi**.
4. Cerca **Dashboard MAG**, premi **Installa** e poi **Avvia**.

</details>

## Cosa fa

### Musica e foto dal telefono, con un QR

Si inquadra il QR sul tablet e il telefono è collegato: nessuna app da installare, nessuna password. Funziona solo con il Wi-Fi di casa e ogni QR apre soltanto la sua pagina.

![Il QR sul tablet, la pagina Musica e la pagina per caricare foto e video](docs/immagini/telefono.webp)

- **Musica, con Music Assistant**: cerchi brani, album, artisti, playlist e radio, scegli le casse, le fai suonare insieme e regoli il volume di ognuna. Coda, preferiti, casuale e ripeti compresi. Il telefono vede solo le casse che abiliti tu.
- **Foto e video del salvaschermo**: li carichi dalla galleria del telefono, anche più di uno alla volta, e li togli quando vuoi. I video pesanti vengono alleggeriti da soli.

Comodo in casa e perfetto per gli ospiti di un B&B.

### Ti dice chi è rientrato

Un avviso con la foto e una piccola mappa, anche sopra il salvaschermo. Toccandolo vedi dov'è, da che ora e la batteria del telefono.

![Avviso di arrivo con foto e mappa](docs/immagini/arrivo.webp)

### Ti saluta, e si ricorda delle feste

Buongiorno, buonasera, Buon Natale. E a mezzanotte del 31 ti fa gli auguri.

![Il saluto di Capodanno](docs/immagini/capodanno.webp)

### Tutto il resto

**Comandi di casa**

- Luci, tapparelle, pulsanti, scene e script
- Clima e riscaldamento a zone, a pavimento o con termosifoni
- TV e lettori: volume, canali e sorgenti
- Allarme, telecamere e **campanello**: quando suonano compare la telecamera
- Aspirapolvere; con Valetudo anche la mappa e la pulizia per stanza
- Una pagina **Stanze**, con luci e tapparella a portata di dito

**Musica sul tablet**

- Pagina Musica completa con Music Assistant: ricerca, playlist, coda, gruppi di casse

**Energia**

- **Piantina 3D** della casa con luci, consumi, temperature, clima e tapparelle di ogni stanza
- Fotovoltaico, batteria, prelievo dalla rete e consumo di ogni dispositivo

**Tutti i giorni**

- Meteo, calendario e raccolta rifiuti: li tocchi e vedi i giorni dopo
- Timer, notizie e partite della tua squadra
- Pagina **Famiglia**: i compiti dei bambini, con i punti
- Avvisi quando qualcosa in casa cambia, per esempio a pulizia finita
- Assistente vocale di Home Assistant dal microfono del tablet: nell'app di Home Assistant funziona anche senza https, nel browser serve una connessione https

**Salvaschermo**

- Foto e video tuoi, da Immich o da Pexels, con orologio e meteo

**Aspetto**

- Foto dietro le card che cambiano quando accendi o spegni, già incluse; puoi usare anche le tue
- Tema chiaro o scuro, colori, sfondi e stile delle card, da una pagina apposta
- Sposti e ridimensioni le card con il dito

**Pensata per il tablet a muro**

- **PIN**: chi usa il tablet comanda la casa ma non tocca le impostazioni
- Una dashboard diversa per ogni tablet, se vuoi
- La stessa disposizione su ogni schermo, più una versione per il telefono
- Schermo intero, senza le barre di Home Assistant
- Esporti tutto in un file e lo rimetti su un'altra installazione

## Domande frequenti

**Costa qualcosa?** No. È gratis per tutti, senza abbonamenti.

**I miei dati dove vanno?** Restano nel tuo Home Assistant. Alcune funzioni usano internet, per esempio la mappa di OpenStreetMap: se vuoi la spegni.

**Che tablet serve?** Uno qualsiasi con l'app di Home Assistant o un browser recente. Per quelli lenti c'è la piantina 3D in qualità bassa.

**Il QR non compare?** Aprilo dall'indirizzo di casa e controlla che la porta 3000 dell'app sia abilitata: è spiegato nella [guida](dashboard_mag/DOCS.md).

**C'è in altre lingue?** Per ora solo in italiano.

## Documentazione e aiuto

- [Guida e opzioni](dashboard_mag/DOCS.md)
- [Novità versione per versione](dashboard_mag/CHANGELOG.md)
- Hai trovato un problema o hai un'idea? [Scrivila qui](https://github.com/ac80013/dashboard-mag/issues)

Vuoi una casa così ma non sai da dove partire? [magsmarthome.it](https://magsmarthome.it)

## Origine e licenza

Dashboard MAG è una versione modificata di [Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant) di **Hidde van Brussel**, a cui va il merito della base. È distribuita con la stessa licenza, **GNU General Public License v3** (vedi [LICENSE](LICENSE)). Le modifiche sono di MAG Smart Home e non sono opera né responsabilità dell'autore originale.

*Le schermate mostrano la vera app con una casa di esempio. Le foto delle card sono create con l'AI.*
