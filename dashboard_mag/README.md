# Dashboard MAG

Dashboard touch per Home Assistant, pensata per tablet a muro, di **MAG Smart Home**.

Stanze, luci, clima, musica, meteo, telecamere, salvaschermo, energia e altro, senza scrivere YAML Lovelace. Si installa come add-on di Home Assistant.

> **Non nasce da zero.** Dashboard MAG è una versione modificata di [Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant) di **Hidde van Brussel**, da cui parte con la versione 0.5.11 (28 ottobre 2026). È distribuita con la stessa licenza, **GNU GPL v3**. Qui sotto trovi cosa è stato cambiato; in fondo, [origine e licenza](#origine-e-licenza).

## Installazione

Richiede Home Assistant 2024.8 o successivo. Si installa dallo store delle app di Home Assistant, aggiungendo il repository `https://github.com/ac80013/dashboard-mag`: la guida è in [DOCS.md](DOCS.md).

## Cosa è stato fatto

Le modifiche rispetto all'originale, in breve. Il dettaglio, versione per versione, è nel [CHANGELOG](CHANGELOG.md).

**Per i clienti**

- Interfaccia solo in italiano; accesso dal menu laterale di Home Assistant (Ingress), senza una password separata.
- **Modalità cliente con PIN**, salvato sul server: Impostazioni e modifica di dashboard, stanze, Energia e famiglia sono bloccate su tutti i dispositivi. Luci, tapparelle, musica e le altre card funzionano normalmente.
- Pagina **Personalizza**: tema, colori, stile delle card, sfondo e salvaschermo, senza entrare nelle Impostazioni.
- **Pubblica in Plance**: crea una plancia di Home Assistant a tutto schermo, così l'app di Home Assistant (anche con un utente non amministratore) parte direttamente dalla dashboard.
- Schermo intero (dalle Impostazioni, dietro PIN) che torna da solo al primo tocco quando si rientra nell'app, modalità tablet, esportazione e importazione, barra di navigazione in basso sul telefono.
- Nell'app di Home Assistant la barra in alto si nasconde da sola e la dashboard occupa tutto lo schermo; sul tablet, in modifica, la tela si allunga fino al bordo basso.

**Uguale su ogni schermo**

- Tutta l'app sta in una «tela» di misura fissa, che si ingrandisce o si rimpicciolisce in proporzione allo schermo. Su tablet, monitor, un account con la barra di Home Assistant e uno senza, card, intestazione e barra laterale hanno la stessa posizione e le stesse proporzioni: cambia solo la grandezza. Se le proporzioni dello schermo sono diverse restano delle fasce vuote; le card non si spostano e non vengono tagliate.
- Una sola disposizione delle card per dashboard, salvata sul server: in modifica si salva da sola e gli altri dispositivi la adottano da soli.

**Card e immagini**

- Sfondi e immagini dietro ogni card (anche animati), diversi per stato; libreria di immagini per tipo di card, con foto già incluse per luci, tapparelle, porte, garage, termostati e scene; tutte le icone Lucide, oppure una propria immagine.
- Nuove card **Riscaldamento** (pavimento e termosifoni), **Tapparella** e **Pulsante / Script**; card Rifiuti ridimensionabile, card Calendario con la sola data; condizioni di visibilità per card e pillole.
- Più dashboard, una per tablet; barra di navigazione a sinistra, a destra, in alto o in basso.

**Energia e salvaschermo**

- **Piantina 3D** della casa (WebGL) nella pagina Energia: stanze e mobili che si spostano e si ruotano, con luci, consumi, temperatura, umidità, clima, tapparelle e musica di ogni stanza; qualità bassa per i tablet lenti.
- Salvaschermo con foto e video dalla cartella `media` di Home Assistant, caricabili dalla dashboard.
- **Telefono con un QR** (solo Wi-Fi di casa, niente da digitare): una pagina per caricare o togliere foto e video del salvaschermo e una per far partire la **musica** (si scelgono e si raggruppano gli altoparlanti, volume del gruppo e di ogni altoparlante; il telefono vede solo quelli abilitati sul tablet). Ogni QR apre solo la sua pagina.
- **Pillole Musica e Foto** sempre in alto (fuori dal limite delle pillole); personalizzabili dal «+» della dashboard (Pillola Musica / Pillola Foto) con le stesse impostazioni delle pillole stat; un tocco mostra il QR.

## Documentazione

| File | Contenuto |
|---|---|
| [DOCS.md](DOCS.md) | Installazione, opzioni e uso |
| [CHANGELOG.md](CHANGELOG.md) | Cosa è cambiato, versione per versione |
| [SECURITY.md](SECURITY.md) | Buone pratiche e segnalazione di problemi |
| [ASSETS.md](ASSETS.md) | Risorse di terze parti (in olandese, come nell'originale) |

## Struttura

| Cartella | Contenuto |
|---|---|
| `src/` | Codice dell'app (Next.js) |
| `prisma/` | Schema del database |
| `public/` | Immagini, font e file statici |
| `homeassistant-addon/rootfs/` | Script di avvio e configurazione nginx dell'add-on |
| `homeassistant-addon/CHANGELOG.md` | Storia del progetto originale, fino alla versione 0.5.11 |

## Origine e licenza

Dashboard MAG è un'opera derivata di **[Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant)**, scritto da **Hidde van Brussel**. Il codice di partenza è la sua versione 0.5.11 (28 ottobre 2026): a lui va il merito della base su cui è costruito il resto. La storia del progetto originale è in [homeassistant-addon/CHANGELOG.md](homeassistant-addon/CHANGELOG.md).

**Avviso di modifica (GNU GPL v3, art. 5).** Questo software è stato modificato da MAG Smart Home a partire dal 2026; l'ultima modifica riportata è del 31 dicembre 2026 (versione 3.11.1). Le modifiche sono elencate sopra e nel [CHANGELOG](CHANGELOG.md). Non sono opera né responsabilità dell'autore originale: i problemi di questa versione vanno segnalati a MAG Smart Home.

Dashboard MAG è distribuita con la stessa licenza, **GNU General Public License v3** (vedi [LICENSE](LICENSE)): puoi usarla, studiarla, modificarla e ridistribuirla alle stesse condizioni, tenendo disponibile il codice sorgente. Il software è fornito senza alcuna garanzia.

Font e altre risorse di terze parti: i font sono sotto licenza SIL OFL ([OFL.txt](OFL.txt)). Le immagini della casa in `public/energy/house/` vengono dall'originale e non sono coperte dalla GPL ma dedicate al pubblico dominio con CC0: vedi [ASSETS.md](ASSETS.md).
