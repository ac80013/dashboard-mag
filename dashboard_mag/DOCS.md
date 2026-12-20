# Dashboard MAG

Dashboard touch per Home Assistant, pensata per tablet a muro. Aggiungi widget, stanze, luci, clima, musica, tapparelle e altro senza scrivere YAML Lovelace.

Realizzata da **MAG Smart Home**.

## Requisiti

- Home Assistant **2024.8** o successivo. Dalla 2024.8 le previsioni meteo funzionano; nelle versioni precedenti restano vuote.
- Assist richiede Home Assistant 2023.5 o successivo.

## Installazione

1. In Home Assistant vai su **Impostazioni → App → Store**.
2. Menu a tre puntini in alto a destra → **Repository**, incolla `https://github.com/ac80013/dashboard-mag` e premi **Aggiungi**.
3. Cerca **Dashboard MAG** nello store, aprila e premi **Installa**.
4. Avvia l'app e aprila dal menu laterale oppure con **Apri interfaccia web**.

La prima installazione compila il progetto sul dispositivo e può richiedere diversi minuti. Gli aggiornamenti compaiono nell'elenco delle app quando esce una nuova versione.

## Configurazione

| Opzione | Descrizione |
|---|---|
| `app_secret` | Facoltativa. Chiave di cifratura (minimo 32 caratteri). Se vuota ne viene generata una stabile e salvata nei dati dell'app. Se la cambi devi salvare di nuovo la connessione a Home Assistant. |
| `dashboard_password` | Facoltativa. Password per l'accesso diretto dalla porta 3000 (vedi **Schermo intero**). Se è vuota ne viene usata una interna casuale, quindi l'accesso diretto resta bloccato. Dal menu laterale di Home Assistant non viene mai chiesta. |
| `upload_code` | Facoltativo. Il telefono si collega di solito inquadrando il QR in Impostazioni → Salvaschermo → Cartella; con questo codice (minimo 4 caratteri) la pagina `http://IP-DI-HOME-ASSISTANT:3000/carica` accetta anche un codice scritto a mano. Cambiandolo, i telefoni già collegati devono ricollegarsi. Dà accesso solo a foto e video del salvaschermo. Non aprire la porta 3000 su internet. |
| `pexels_api_key` | Facoltativa. Chiave [Pexels](https://www.pexels.com/api/) per foto e video del salvaschermo. |
| `immich_url` | Facoltativa. URL di Immich (es. `http://192.168.1.50:2283`). Ha la precedenza su quello salvato nel browser. |
| `immich_api_key` | Facoltativa. Chiave API di Immich per il salvaschermo. |
| `music_assistant_url` | Facoltativa. URL di Music Assistant (es. `http://192.168.1.50:8095`). |
| `music_assistant_token` | Facoltativa. Token API di Music Assistant. |

L'interfaccia è disponibile solo in italiano.

## Collegamento a Home Assistant

Quando è installata come add-on, la dashboard si **collega automaticamente** a Home Assistant tramite il Supervisor: non servono né URL né token a lunga durata.

Se vuoi collegarti a un'altra istanza di Home Assistant, vai in **Impostazioni → Connessione** e inserisci URL e token.

## Accesso

La dashboard si apre dal **menu laterale** di Home Assistant (Ingress). L'accesso è protetto dall'autenticazione di Home Assistant, quindi non c'è una password separata. Con `panel_admin: false` nel `config.yaml` dell'add-on la voce del menu è visibile anche agli utenti non amministratori (i clienti).

La porta 3000 serve solo per l'accesso diretto da tablet (vedi **Schermo intero**) e richiede la `dashboard_password`: non aprirla su internet.

## Dati

Database SQLite e file caricati sono salvati nella cartella persistente `/data` dell'add-on e restano dopo gli aggiornamenti.

## Supporto

MAG Smart Home.

## Sfondi, icone e immagini

Nella modifica di una card premi **Aspetto**: scegli l'icona (tutte le icone, oppure una tua immagine) e lo sfondo. Per lo sfondo puoi impostare un'immagine predefinita e immagini diverse per stato (acceso, spento, aperto, a casa...). Formati: PNG, JPG, GIF, WebP, SVG (anche animati). Le immagini si caricano nella libreria e si riusano ovunque.

## Barra di navigazione e tablet

In **Impostazioni → Interazione e tablet**:

- **Barra di navigazione**: sinistra, destra, in alto, in basso (solo per il dispositivo che stai usando).
- **Modalità tablet**: nasconde il pulsante Impostazioni nella barra. Per rientrare: 5 tocchi veloci sull'orologio in alto (con la modalità cliente attiva chiede il PIN).
- **Piantina 3D in qualità bassa**: toglie ombre e bordi levigati. Utile sui tablet lenti.
- **Dashboard di questo dispositivo**: crea più dashboard, duplicale, rinominale, eliminale e scegli quale mostra ogni tablet. **Copia link** dà un indirizzo (`...?dashboard=ID`) che imposta la dashboard del tablet al primo accesso; si possono aggiungere anche `&nav=bottom`, `&kiosk=on`, `&quality3d=low` e `&habar=hide` (vedi [Barra di Home Assistant](#barra-di-home-assistant-nellapp)).

## Stessa dashboard su ogni schermo

Tutta l'app (dashboard, Stanze, Musica, Personalizza, Impostazioni, Energia, Calendario, Famiglia…) sta in una «tela» di misura fissa, che si ingrandisce o si rimpicciolisce in proporzione per riempire lo schermo. Su tablet, monitor, un account con la barra di Home Assistant e uno senza, le card, l'intestazione e la barra laterale restano nello stesso posto e con le stesse proporzioni: cambia solo la grandezza di tutto.

- **Misura di riferimento**: è quella dello schermo su cui la disposizione è stata creata la prima volta, o da cui hai premuto «Ripristina disposizione». Conviene crearla da uno schermo con le proporzioni di quello finale, ad esempio dal PC con la finestra a misura di tablet.
- **Fasce vuote**: se le proporzioni dello schermo sono diverse restano delle fasce vuote ai lati (o sotto). Le card non si spostano e non vengono tagliate.
- **Telefono in verticale**: niente tela. Il telefono ricava la sua disposizione da quella condivisa e non la modifica.
- **Telefono in orizzontale**: la dashboard è una copia ridotta della stessa. Le altre pagine restano a misura normale, perché altrimenti sarebbero troppo piccole per leggere.
- **Tablet in modifica**: se la tela è più bassa dello schermo (ad esempio un tablet 4:3 con una disposizione fatta su un PC 16:9), entrando in modifica si allunga in basso fino al bordo, al massimo fino alle proporzioni 4:3. Le card restano alla stessa distanza dall'alto, quelle che prima non entravano trovano posto nello spazio nuovo. La nuova misura vale per tutti gli schermi. Non succede con il mouse (un computer che allarga la finestra) e la tela non si accorcia mai.

## Disposizione delle card

La disposizione è **una sola per ogni dashboard**, salvata sul server, e vale per tutti i dispositivi e gli account.

- In modifica ogni spostamento o ridimensionamento si salva da solo: non serve premere «Fatto».
- Gli altri dispositivi la adottano da soli, senza ricaricare la pagina: quando aprono la dashboard, quando ci tornano e ogni 30 secondi.
- Se la disposizione è venuta male: **Impostazioni → Interazione e tablet → Disposizione delle card → Ripristina disposizione** (chiede conferma). La cancella per tutti: le card si risistemano da sole e lo schermo da cui l'hai premuto diventa il nuovo riferimento.

## Stack (meteo, calendario, rifiuti)

Toccando la card visibile nella stack si apre una scheda con gli altri giorni: **meteo** (previsioni orarie e della settimana), **calendario** (il mese e gli appuntamenti del giorno scelto) e **rifiuti** (i prossimi 7 giorni). La rotazione si ferma finché la scheda è aperta. Si chiude con la freccia, toccando fuori o con Esc. Per cambiare card si scorre di lato; la pressione lunga entra in modifica.

Il sensore dei rifiuti testuale («Oggi: Umido», «Domani: Plastica») dice solo oggi e domani: per gli altri giorni la scheda usa le raccolte già annunciate nello storico di Home Assistant (ultime 4 settimane) e avvisa che sono una settimana tipo. Se lo storico del sensore è breve, i giorni mai visti restano con «—».

## Card «Riscaldamento»

In modifica premi **Aggiungi tessera → Riscaldamento**. Spunta le zone (termostati, interruttori, valvole, sensori on/off) e, se serve, cambia nome e tipo (pavimento o termosifone). Gli split si comandano con la card Clima. Puoi scegliere la **grandezza delle zone** (piccola, media, grande), se **mostrare lo stato** (Riscalda, Spento, temperature) e la larghezza della card. Ogni zona ha un disegno animato quando è accesa e in alto vedi «X di Y accesi».

## Pagina «Personalizza»

Il tasto con la tavolozza nella barra apre la pagina con **tema** (chiaro, scuro, sistema), **colore**, **stile delle card**, **sfondo** (anche diverso per tema chiaro e scuro) e tutto il **salvaschermo** (acceso/spento, foto, orologio, meteo...). Non serve il PIN e non si entra nelle Impostazioni: con la modalità cliente attiva, tutto il resto resta bloccato.

## Modalità cliente (PIN)

In **Impostazioni → Interazione e tablet → Modalità cliente (PIN)** scegli un PIN di 4-12 caratteri. Il PIN è salvato sul server e vale per **tutti** i dispositivi:

- Impostazioni e modifica di dashboard, stanze, Energia e famiglia chiedono il PIN.
- Il server rifiuta qualsiasi modifica alla configurazione senza sblocco, anche se qualcuno apre l'indirizzo con parametri diversi o cancella i dati del browser.
- Dopo l'inserimento il dispositivo resta sbloccato 2 ore, oppure fino a quando premi il lucchetto nella barra.
- Luci, tapparelle, musica e le altre card continuano a funzionare normalmente.
- Se perdi il PIN: da terminale (SSH) elimina il file `owner-pin.json` nella cartella dati dell'add-on (`/mnt/data/supervisor/addons/data/<nome-add-on>/`) e riavvia l'add-on.

## Plance di Home Assistant

Per far partire l'app Home Assistant (telefono o tablet) direttamente da una tua dashboard:

1. In **Impostazioni → Informazioni → Plance di Home Assistant** premi **Pubblica in Plance** sulla dashboard scelta (serve il PIN se la modalità cliente è attiva).
2. Se compare l'avviso, riavvia Home Assistant una volta. Poi ricarica la pagina di Home Assistant.
3. In Home Assistant vai in **Impostazioni → Plance**, apri il menu ⋮ della plancia e scegli **Imposta come predefinita**.

Un utente non amministratore vede soltanto le plance, non le impostazioni di Home Assistant. Se reinstalli l'add-on o ne cambi il nome premi di nuovo **Aggiorna**.

## Barra di Home Assistant nell'app

Dentro l'app Companion di Home Assistant (nel pannello dell'add-on e nella plancia con la card Dashboard MAG) sopra la dashboard c'è la barra con il titolo e il pulsante del menu. Dashboard MAG la nasconde da sola dentro l'app Companion, così la dashboard sale a occupare tutto lo schermo; resta nascosta anche quando esci dall'app e rientri. Nella plancia la dashboard è alta lo schermo meno le barre di Android (stato in alto, navigazione in basso), con la barra di Home Assistant nascosta o visibile: il fondo non finisce mai sotto lo schermo.

In **Impostazioni → Interazione e tablet → Barra di Home Assistant** (la riga compare solo dentro Home Assistant) puoi scegliere se nasconderla o no per questo dispositivo. Con la barra nascosta lo stesso punto ha il pulsante **Apri menu di Home Assistant**, per andare alle altre pagine. Insieme alla barra in alto si nasconde anche il **menu laterale** di Home Assistant (come «Nascondi sempre la barra laterale» del profilo; se l'avevi già nascosto tu non lo tocca, e spegnendo l'impostazione lo rimette com'era). Dal link: `?habar=hide` la nasconde, `?habar=show` la lascia, `?habar=auto` torna alla scelta automatica (nascosta solo nell'app Companion).

## Schermo intero

Il pulsante **Schermo intero** è in **Impostazioni → Interazione e tablet** (dove il browser lo consente) e nasconde la barra di Home Assistant. Non è nella barra di navigazione: con la modalità cliente attiva, per attivarlo e per uscirne dal pulsante servono le Impostazioni, quindi il PIN. Il gesto del tablet per uscire (swipe dall'alto o tasto indietro) può comunque chiuderlo.

Quando esci dall'app e rientri Android toglie lo schermo intero da solo: Dashboard MAG lo rimette al primo tocco sullo schermo. Se invece lo togli tu (dal pulsante o dal gesto del tablet) resta tolto finché non lo riattivi.

A schermo intero dentro Home Assistant la dashboard resta nella parte di schermo che si vede: se l'app Android lascia le barre di stato e di navigazione sopra lo schermo intero, la tela parte dopo la barra di stato e finisce prima di quella di navigazione. Per capire cosa vede un tablet, l'app scrive nel registro dell'add-on le righe `[screen-diag]` con le misure (solo numeri) dopo l'avvio e a ogni cambio di schermo intero.

In alternativa apri la dashboard dall'indirizzo diretto `http://IP-DI-HOME-ASSISTANT:3000` (serve la porta 3000 abilitata nelle opzioni di rete dell'add-on e una `dashboard_password`) e installala sulla schermata Home come app.

## Telefono con un QR: musica e foto

Il telefono (con il Wi-Fi di casa) si collega inquadrando un QR mostrato dal tablet: non c'è niente da scrivere. Ogni QR dà accesso a **una sola cosa**.

- **Musica** (`/musica`): scegli gli altoparlanti, premi **Aggiungi** per farne suonare più di uno insieme, cerca o scegli tra recenti e playlist, regola il **volume del gruppo** (lettore grande) e quello di **ogni altoparlante** (cursore sulla sua scheda). Il telefono vede e comanda **solo gli altoparlanti abilitati sul tablet** in Impostazioni → Music Assistant (se non ne hai scelto nessuno, li vede tutti). Il limite è applicato dal server.
- **Foto e video** (`/carica`): aggiunge o toglie foto e video del salvaschermo.

Dove si trova il QR:

- **Pillole**: le pillole **Musica** e **Foto** sono sempre in alto, nella dashboard e nella pagina Musica (non contano nel limite delle pillole fissate); un tocco apre il QR. Si spengono da Impostazioni → Dispositivo → «Pillole QR». Per personalizzarle, in modifica della dashboard premi «+» e scegli **Pillola Musica (QR)** o **Pillola Foto (QR)**: sono pillole stat (testo, icona, colore, dimensione, fissa in alto o libera sulla dashboard, duplica, rimuovi) e al posto di quella automatica compare la tua.
- **Foto**: anche in Impostazioni → Salvaschermo → Cartella.

Un telefono resta collegato per 90 giorni. Serve la porta 3000 abilitata nelle opzioni di rete dell'add-on; non aprirla su internet.

## Esporta e importa

In **Impostazioni → Informazioni**: **Esporta** scarica un file con dashboard, stanze, pagina Energia e piantina 3D. **Importa da file** li ripristina (anche su un'altra installazione). Non include password, token di Home Assistant e immagini caricate.

## Backup di Home Assistant

Dalle impostazioni di Home Assistant (Sistema → Backup) crea un backup completo o parziale includendo l'add-on **Dashboard MAG**: i dati (database, piantina, PIN) vengono salvati con il backup.

## Origine e licenza

Dashboard MAG è una versione modificata di [Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant) di Hidde van Brussel (versione 0.5.11), distribuita con la stessa licenza, **GNU GPL v3**. Cosa è stato cambiato: [README](README.md) e [CHANGELOG](CHANGELOG.md).
