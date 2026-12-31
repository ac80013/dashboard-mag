# Changelog

**Dashboard MAG** è una versione modificata di [Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant) di Hidde van Brussel (licenza GNU GPL v3), da cui parte con la versione 0.5.11. Qui sotto ci sono le modifiche fatte da **MAG Smart Home**, dalla più recente alla più vecchia. Ultima modifica: 31 dicembre 2026 (versione 3.11.1).

La storia del progetto originale, fino alla 0.5.11, è in [homeassistant-addon/CHANGELOG.md](homeassistant-addon/CHANGELOG.md).

## [3.11.1]

- **Personalizza e pagina di caricamento dal telefono**: l'elenco dei file del salvaschermo mostra un fotogramma fermo di ogni video. Prima caricava tutti i video originali insieme per farne vedere l'anteprima, e i tablet da parete si bloccavano.

## [3.11.0]

**KODI**, l'assistente vocale di MAG Smart Home, sui dispositivi con la dashboard.

KODI è un'integrazione di Home Assistant a parte. Dove c'è, ogni tablet, telefono o PC con la dashboard può diventare un suo satellite: risponde a «Ehi Kodi», sa in che stanza è, parla dal dispositivo o da una cassa di casa e si vede in Home Assistant insieme agli altri satelliti. Dove non c'è non cambia niente: resta la voce di base, con le parole riconosciute dal browser («Okay Nabu», «Hey Jarvis»…).

- **Satellite vocale**: Impostazioni → App → Satellite vocale. Con KODI ci sono stanza, cassa e voce, le stesse che si vedono in Home Assistant.
- **Anello animato** in basso mentre ascolta, pensa e risponde: si vede anche sopra il salvaschermo. Un tocco lo interrompe.
- **Tasto del microfono in alto**: con KODI basta un tocco e si parla.
- Funziona con qualsiasi larghezza dello schermo, con o senza la barra di Home Assistant.

Per restare sempre in ascolto serve un indirizzo **https** e la dashboard aperta sullo schermo (il salvaschermo va bene). Con un indirizzo http, nell'app di Home Assistant, il tasto in alto apre l'Assist dell'app, come nella 3.9.1.

## [3.9.1]

Microfono anche senza https.

- Nell'**app di Home Assistant** il pulsante del microfono apre l'Assist dell'app, che ascolta anche con un indirizzo di casa in http (`http://192.168…`). Non servono certificati né impostazioni sul tablet.
- In un browser normale senza https le impostazioni spiegano perché il microfono è bloccato e cosa fare.

## [3.9.0]

Chi rientra e chi esce, con la mappa.

### Novità

- **Avviso di arrivo e uscita**: «Antony è rientrato», «Giulia è uscita», con la foto della persona e una piccola mappa. Compare in alto a destra per 12 secondi, **anche sopra il salvaschermo**.
- **Scheda della persona**: toccando l'avviso (o la riga nella campanella) si apre con dov'è adesso, da che ora, la mappa ingrandibile e la batteria del telefono.
- Gli arrivi e le uscite restano nella **campanella** per un giorno, anche se la pagina si ricarica. Uscite e rientri entro 3 minuti (GPS che balla) si annullano; un riavvio di Home Assistant non crea avvisi.
- Impostazioni → Notifiche → **Arrivi e uscite**: si spegne tutto o solo la mappa, su ogni dispositivo.
- La mappa è di OpenStreetMap e passa dall'add-on: serve internet; senza, l'avviso compare lo stesso.

## [3.8.0]

Il saluto nella Home.

### Novità

- **Card Saluto** (dal «+» → Saluto): scritta grande «Buongiorno / Buon pomeriggio / Buonasera, Nome» che cambia da sola con l'ora. Nei giorni di festa fa gli auguri: Vigilia, Natale, Santo Stefano, San Silvestro, Buon anno, Epifania, Pasqua, Pasquetta, Ferragosto. Si scelgono nome, larghezza (più è larga, più la scritta è grande) e colore (automatico, bianco, scuro). Si mette dove si vuole e non sposta le altre card. Anche una card Testo già presente può diventare un saluto: Tipo → Saluto.

## [3.7.6]

Salvaschermo con i video: il tablet non si blocca più per i file troppo pesanti.

### Correzioni

- **Copie leggere dei video**: per ogni video della cartella l'add-on prepara da solo una copia più piccola (H.264, lato massimo 1280, senza audio) e il salvaschermo usa quella. Gli originali restano dove sono e non si toccano. I video nuovi si convertono uno alla volta, a bassa priorità; finché una copia non è pronta quel video si salta, se c'è altro da mostrare. Le copie stanno nella cartella dati dell'add-on e si cancellano quando si toglie il video.
- **Memoria liberata dopo ogni video**: il video tolto dallo schermo viene svuotato, così il tablet non accumula memoria e decoder.
- **Video tenuti dal browser**: i video già visti si possono riusare senza riscaricarli ogni volta.

Il `Dockerfile` aggiunge `ffmpeg`: senza, il salvaschermo continua a funzionare con gli originali.

## [3.7.5]

Pagina Musica del QR più completa, e si vedono le immagini.

### Correzioni

- Copertine di brani, album, artisti, playlist e radio: ora si vedono. Prima passavano tutte dal server, che ne rifiutava molte; ora si prova l'indirizzo su internet e poi il server, e se non c'è nulla compare l'icona della nota.

### Novità

- Menu «⋯» su ogni elemento: Riproduci ora, Riproduci dopo, Aggiungi alla coda, Avvia radio da qui.
- Coda («Prossimi brani»): si vede cosa suonerà, si tocca un brano per farlo partire, si toglie dalla coda con il cestino. «Svuota coda» chiede una seconda pressione per confermare.
- Preferiti: dal menu «⋯» si aggiunge un elemento ai preferiti o lo si toglie (per quelli già nei preferiti).
- Lettore: barra del brano da trascinare, casuale, ripeti (tutto / uno), muto.
- Altoparlanti: pulsante «Tutte insieme» / «Separa».
- Più contenuti: radio, album, artisti e brani preferiti, oltre a recenti e playlist; nella ricerca filtri Tutto / Brani / Album / Artisti / Playlist / Radio.
- Test dell'elenco comandi aggiornati (prima uno falliva già).

## [3.7.4]

Barra e menu di Home Assistant non rispuntano più.

### Correzioni

- **Barra laterale di Home Assistant nascosta**: dentro l'app, con «Barra di Home Assistant» attiva, la dashboard nasconde anche il menu laterale (come «Nascondi sempre la barra laterale» nel profilo di Home Assistant). Prima la sua assenza dipendeva dallo schermo intero, che Android toglie ogni tanto: ora resta nascosta anche quando lo schermo intero finisce. Se l'avevi già nascosta tu dal profilo non la tocca; spegnendo l'impostazione la rimette com'era.
- **Barra in alto**: se Home Assistant si ridisegna (riconnessione, plancia aggiornata) e perde la regola che la nasconde, la dashboard la rimette entro 3 secondi, senza aspettare di uscire e rientrare dall'app.

## [3.7.3]

Le pillole Musica e Foto ci sono già, senza doverle aggiungere.

### Novità

- **Pillole Musica e Foto sempre in alto** nella dashboard e nella pagina Musica, nello stile delle pillole stat, **fuori dal limite** delle pillole fissate. Non serve aggiungerle dal «+». Se vuoi personalizzarle (testo, icona, colore, dimensione, posizione) aggiungi dal «+» una Pillola Musica o Foto: quella automatica allora non compare. Si spengono da Impostazioni → Dispositivo → «Pillole QR».

## [3.7.2]

Tutte le pillole in alto, in fila, fino a 10.

### Correzioni

- **Pillole in alto in orizzontale**: tornano tutte in fila (nella 3.7.1 dalla quinta in poi finivano dietro «+N»).

## [3.7.1]

Più di 4 pillole in alto.

### Correzioni

- **Pillole nella barra in alto**: il limite passa da 4 a **10**. In orizzontale sono **tutte in fila**, come prima; in verticale la prima è in vista e le altre dietro «+N».

## [3.7.0]

Musica e foto dal telefono con un QR, pillole stat per aprirli, grafica nuova.

### Novità

- **Musica dal telefono**: pagina `/musica` raggiungibile con un QR (solo Wi-Fi di casa, nessun login da digitare). Si scelgono e si **raggruppano** gli altoparlanti, si cerca e si fa partire la musica, si regolano **il volume del gruppo e quello di ogni altoparlante**. Il telefono vede e comanda **solo gli altoparlanti abilitati sul tablet** (Music Assistant della dashboard): il controllo è fatto dal server, non solo dalla pagina. Il QR dà accesso solo alla musica: non apre foto, impostazioni o altro.
- **Pillole Musica e Foto come pillole stat**: dal «+» della dashboard si aggiungono **Pillola Musica (QR)** e **Pillola Foto (QR)**. Hanno le stesse impostazioni delle altre pillole stat (testo, icona, colore, dimensione, fissa in alto o libera sulla dashboard, duplica, rimuovi); un tocco apre il QR. Nella pagina Musica le due pillole sono sempre in alto (si spengono da Impostazioni → Dispositivo → «Pillole QR»).
- **Grafica nuova** per la pagina musica e per quella di caricamento foto e video del telefono (tema scuro, lettore con copertina, altoparlanti a schede, griglia dei file con avanzamento).

### Per chi aggiorna

- Serve **Ricostruisci** dell'add-on: è cambiata la configurazione di nginx (`/musica`).
- Le pillole automatiche in alto sulla dashboard sono sostituite dalle pillole stat: vanno aggiunte dal «+».

## [3.6.5]

Salvaschermo: foto e video non più tagliati, data e meteo allineati all'ora.

### Novità

- **Foto e video della cartella interi**: si taglia al massimo il 12% circa; una foto o un video con proporzioni più diverse (per esempio quelli verticali del telefono) si vedono **interi**, sopra una copia sfocata di se stessi. Una foto mostrata intera non si ingrandisce oltre 2,5 volte la sua misura, così le foto piccole non vengono sgranate né sembrano deformate.
- **Orologio**: la data e il meteo (temperatura, luogo, condizioni) ora partono sotto e sopra l'**ora**, non più dai minuti.

## [3.6.4]

Lo schermo intero torna anche dopo aver cambiato pagina o aperto le impostazioni.

### Correzioni

- **Schermo intero**: se finiva cambiando pagina, aprendo le impostazioni o aggiornando la plancia, la dashboard pensava che l'avessi tolto tu e smetteva di volerlo, così dovevi rimetterlo dall'impostazione. Ora lo rimette **subito** (se il browser considera ancora valido il tocco) oppure **al primo tocco dopo**, ovunque. Si toglie davvero solo con «Esci dallo schermo intero».

## [3.6.3]

Correzione: il caricamento di foto e video del salvaschermo dava «Controlla che la cartella sia scrivibile».

### Correzioni

- **Cartella del salvaschermo nell'add-on**: l'add-on non aveva accesso alla cartella `media` di Home Assistant, quindi non poteva salvare i file. Ora la cartella `media` è collegata (`media:rw`) e l'app può scriverci: foto e video vanno in `media/screensaver` (visibile anche da Samba). Se per qualche motivo `media` non è disponibile usa `/data/screensaver`, che resta salvata.
- Dopo l'aggiornamento Home Assistant può chiedere di **aggiornare** l'add-on (nuovo accesso alla cartella `media`): fallo da Impostazioni → App → Dashboard MAG.

## [3.6.2]

Correzione: il QR per il telefono portava alla schermata «Sblocca la dashboard».

### Correzioni

- **QR «Carica dal telefono»**: se il tablet aveva aperto la dashboard da Home Assistant, l'indirizzo nel QR conteneva il percorso interno di Home Assistant e sulla porta 3000 finiva nella password. Ora il QR usa l'indirizzo corto `http://IP:3000/carica`, che funziona in tutti i casi.
- La pagina «Carica» non chiede più dati che richiedono la password della dashboard e non si ricarica a vuoto.

## [3.6.1]

Pagina «Carica» per aggiungere o togliere foto e video del salvaschermo dal telefono, solo dalla rete di casa.

### Novità

- **Carica dal telefono, senza scrivere niente**: sul tablet, in Impostazioni → Salvaschermo → Cartella, compare un **QR**. Il cliente lo inquadra col telefono collegato al Wi-Fi di casa e si collega da solo alla pagina «Carica» (`http://IP-DI-HOME-ASSISTANT:3000/carica`), dove può aggiungere o eliminare foto e video del salvaschermo. Il collegamento **non apre nient'altro**: né dashboard, né impostazioni, né comandi della casa. Resta valido 90 giorni sul telefono. Funziona solo in rete locale: la porta 3000 non va aperta su internet. Il QR compare quando il tablet usa l'indirizzo di casa (IP o nome .local), non da fuori.
- Facoltativo: con l'opzione `upload_code` (minimo 4 caratteri) la pagina accetta anche un codice scritto a mano; cambiando il codice i telefoni già collegati devono ricollegarsi.
- Il limite di caricamento della porta 3000 sale a 160 MB, in linea con i video da 150 MB.
- In Impostazioni → Salvaschermo → Cartella compare l'indirizzo da usare dal telefono.

## [3.5.1]

La card Media comanda anche le TV: accensione, volume, canale e sorgente.

### Novità

- **Card Media: controlli TV**: se il dispositivo li supporta, la card mostra il tasto di accensione/spegnimento in alto (verde quando è acceso), una riga con volume − / muto / volume + e canale precedente/successivo, e il tasto «Sorgenti e canali» che apre l'elenco delle sorgenti (ingressi, app, canali) da scegliere con un tocco. A TV spenta compaiono «Spenta» e il tasto «Accendi». Gli altoparlanti senza queste funzioni restano come prima.

## [3.5.0]

La card Pulsante ora gestisce anche gli interruttori, e le card strette non tagliano più il nome.

### Novità

- **Card Pulsante: interruttori**: oltre a script, pulsanti e scene, la card Pulsante accetta gli interruttori (`switch.*`), per esempio un «Apri portone». Al tocco l'interruttore viene acceso; se è a impulso, torna spento da solo. Gli interruttori compaiono anche nell'elenco delle entità della card Pulsante.

### Miglioramenti

- **Card Pulsante e Persona strette**: le card orizzontali più strette di 180 px usano margini interni più piccoli, così nomi lunghi come «Buongiorno» o «Buonanotte» entrano interi e si possono mettere tre card per riga. Le card più larghe e quelle quadrate restano come prima.

## [3.4.2]

La tessera della stanza risponde di nuovo al tocco.

### Correzioni

- **Tessera stanza: tocco sui pulsanti e sulla tessera**: la pressione lunga (quella che porta in modifica) catturava il puntatore e, in Chrome, il click non arrivava più né ai pulsanti (luce, tapparella) né alla tessera, che quindi non aprivano nulla. Ora la pressione lunga non cattura il puntatore e non parte sui pulsanti.

### Note

- Tenere premuto un pulsante non fa più entrare in modifica; la pressione lunga sul resto della tessera funziona come prima.

## [3.4.1]

Il pulsante tapparella della tessera stanza ora apre il popup della tapparella.

### Correzioni

- **Tessera stanza: pulsante tapparella**: un tocco non muove più la tapparella direttamente, ma apre lo stesso popup della card Tapparella, con la posizione (slider) e i tasti Su, Stop e Giù. Si chiude toccando fuori o con Esc. Il pulsante resta giallo quando la tapparella è aperta e pulsa mentre si muove.

### Note

- Il popup è ora un unico componente, usato sia dalla card Tapparella sia dalla tessera stanza: nella card non cambia nulla, a parte la chiusura con Esc.
- Il nome mostrato nel popup è quello della tapparella in Home Assistant; se manca, quello della stanza.
- Il suggerimento del campo «Tapparella» nella modifica della tessera è stato aggiornato.

## [3.4.0]

La tessera della stanza ora ha anche il pulsante della tapparella.

### Novità

- **Tessera stanza: pulsante tapparella**: nella modifica della tessera «Stanza» c'è il nuovo campo «Tapparella». Se lo si compila, accanto alla luce compare un'icona: un tocco apre la tapparella, se è aperta la chiude, e mentre si muove la ferma. L'icona è gialla quando la tapparella è aperta e pulsa mentre si muove; se la tapparella non è raggiungibile il pulsante è disattivato.

### Note

- Il campo è facoltativo: le tessere già create restano come prima.
- Il tocco sul pulsante non apre la pagina della stanza, come per la luce.

## [3.3.4]

La stack con meteo, calendario e rifiuti ora si può toccare: si apre una scheda con gli altri giorni.

### Novità

- **Stack: tocco sulla card**: toccando la card visibile nella stack (la rotazione si ferma finché la scheda è aperta) si apre una scheda dal basso, che si chiude con la freccia, toccando fuori o con Esc. Lo swipe per cambiare card e la pressione lunga per modificare funzionano come prima.
  - **Meteo**: le previsioni orarie e dei giorni della settimana (la stessa scheda del meteo da solo).
  - **Calendario**: il mese, con i giorni che hanno eventi segnati; toccando un giorno compaiono i suoi appuntamenti (dei calendari scelti in Impostazioni → Calendario). Toccando il nome del mese si torna a oggi.
  - **Rifiuti**: i prossimi 7 giorni con le raccolte di ogni giorno. Il sensore testuale («Oggi: Umido», «Domani: Plastica») conosce solo oggi e domani: gli altri giorni si ricavano dalle raccolte che ha già annunciato (storico di Home Assistant, ultime 4 settimane) e la scheda lo scrive. Con i sensori che danno le date (una per frazione) si vedono le prossime raccolte con la loro data.
- Nessuna modifica alla card delle Plance né alla plancia: la scheda è tutta nell'app.

### Note

- Il tocco non si apre in modifica e nemmeno sui pulsanti dentro la card.
- Le card musica, luci e le altre nella stack restano come prima.

## [3.3.3]

Per il tablet con l'app Companion di Home Assistant: lo schermo intero non taglia più la dashboard e la barra in alto (orologio e matita) è sottile.

### Correzioni

- **Barra di Home Assistant che restava sul tablet**: la 3.3.2 la nascondeva solo nel pannello dell'add-on aperto dal menu laterale, non nella plancia con la card Dashboard MAG, che è quella che apre il tablet. Ora sparisce anche lì (dentro l'app Companion, o dove l'hai scelto nelle Impostazioni) e la dashboard sale a occupare il suo posto.
- **Fondo della dashboard sotto lo schermo**: il riquadro della card era alto «tutto lo schermo meno la barra» senza contare la barra di stato e la barra di navigazione di Android, che l'app Companion lascia libere sopra e sotto la pagina: il fondo finiva sotto lo schermo. Ora l'altezza le tiene da conto, con la barra visibile o nascosta, e vale anche per la card già pubblicata.
- **Schermo intero tagliato**: a schermo intero la misura dello schermo si rimisura quando lo schermo intero cambia (anche se Android non manda «resize», e di nuovo dopo un istante, quando la finestra si è assestata), non supera mai la misura dello schermo vero (l'app Android a volte dà al riquadro una finestra più alta) e, se le barre di Android restano sopra lo schermo intero, la tela parte dopo la barra di stato e finisce prima di quella di navigazione. Fuori dallo schermo intero in Home Assistant, e con la pagina aperta da sola, la misura è quella di prima.

### Novità

- **Barra in alto sottile**: la barra con l'orologio, la temperatura e la matita di modifica è meno alta e la sfumatura sotto è corta (il vetro resta). Lo spazio riservato sotto la barra non cambia: le card, anche quelle messe in automatico, restano dove erano.
- **Misure dello schermo nel registro**: dentro Home Assistant l'app manda al registro dell'add-on, dopo l'avvio e a ogni cambio di schermo intero, una riga `[screen-diag]` con le misure della finestra, dello schermo e delle barre di Android (solo numeri). Serve a capire cosa vede il tablet se qualcosa non torna.

### Note

- La card delle Plance non va aggiornata e la plancia non va ripubblicata: il correttivo dell'altezza lo applica l'app dal riquadro.

## [3.3.2]

Per il tablet con l'app Companion di Home Assistant: la barra in alto non ruba più spazio, lo schermo intero torna da solo e la dashboard riempie lo schermo fino in fondo.

### Novità

- **Barra di Home Assistant nascosta nell'app**: dentro l'app Companion (e in qualsiasi pannello di Home Assistant) la barra con il titolo e il pulsante del menu sparisce e la dashboard sale a occupare il suo posto. Resta nascosta anche quando esci dall'app e rientri. In **Impostazioni → Interazione e tablet** c'è l'interruttore «Barra di Home Assistant» (compare solo dentro Home Assistant) e il pulsante «Apri menu di Home Assistant» per tornare alle altre pagine. Si può scegliere anche dal link con `?habar=hide`, `?habar=show` o `?habar=auto` (auto: nascosta solo nell'app Companion).
- **Schermo intero che torna**: quando esci dall'app e rientri, Android toglie lo schermo intero da solo; ora la dashboard lo rimette al primo tocco, senza passare dalle Impostazioni. Se invece lo tolgono dal pulsante o dal gesto del tablet, resta tolto.
- **La tela segue l'altezza del tablet**: sul tablet (schermo a tocco, oppure app Companion), quando entri in modifica e la tela è più bassa dello schermo, si allunga in basso fino al bordo, entro le proporzioni 4:3. Prima restava un vuoto sotto e non si potevano mettere card oltre un certo punto. Le card restano alla stessa distanza dall'alto: si spostano solo i riferimenti dal basso. La nuova misura si salva sul server insieme alle posizioni e gli altri schermi la adottano da soli. Le card che non entravano trovano posto nello spazio nuovo.

### Correzioni

- **Riga sotto l'intestazione sul tablet**: con la tela ridotta (ad esempio al 93%) il browser arrotonda le misure e un'intestazione che finisce proprio su un multiplo di 16 px faceva scendere la riga di altri 16 px, e con lei le card automatiche, rispetto allo schermo che aveva creato la disposizione. Ora la misura è arrotondata al centesimo di pixel e la riga è la stessa su tutti gli schermi.

### Note

- Il mouse e la finestra di un computer non allungano la tela: lo fa solo un tablet o telefono (schermo a tocco, oppure app Companion) mentre sei in modifica. La tela non si accorcia mai, nemmeno se lo schermo diventa più basso (barra di Home Assistant che ricompare, tastiera).
- Dopo una modifica fatta dal tablet la tela diventa più alta per tutti. Sugli schermi con proporzioni più larghe (monitor 16:9) la dashboard si vede un po' più piccola, con due fasce vuote ai lati.

## [3.3.1]

### Novità

- **Stessa tela in tutte le pagine**: nella 3.3.0 solo la dashboard stava nella tela di misura fissa. Le altre pagine (Stanze, Musica, Personalizza, Impostazioni, Energia, Calendario, Famiglia, Aspirapolvere) avevano barra laterale e intestazione di una grandezza diversa, e passando da una pagina all'altra la barra cambiava misura. Ora la tela avvolge tutta l'app: barra, intestazione e pagine hanno la stessa posizione e la stessa proporzione ovunque, su qualsiasi schermo.
- **Primo disegno già a misura**: se il dispositivo ricorda già la tela, la pagina resta nascosta finché non è pronta e compare subito alla grandezza giusta, senza il salto da piccolo a grande (dopo 3 secondi compare comunque).

### Correzioni

- **Pagina Energia**: la casa e gli spazi venivano calcolati sulla finestra del browser e non sulla tela, e su certi schermi la casa risultava troppo grande. Ora seguono la tela.
- **Finestre e pannelli alti** (notizie, calendario, aspirapolvere, elenchi, finestre della dashboard): l'altezza massima era calcolata sullo schermo e, con la tela ingrandita, potevano risultare più alti della tela. Ora seguono l'altezza della tela.

### Note

- **Telefono in orizzontale**: la dashboard resta una copia ridotta, ma le altre pagine restano a misura normale, perché sotto il 60% di ingrandimento sarebbero troppo piccole per leggere.
- Telefono in verticale e schermi stretti: nessun cambiamento.

## [3.3.0]

### Novità

- **Dashboard uguale su ogni schermo**: header, barra laterale e card stanno in una «tela» di misura fissa che si ingrandisce o si rimpicciolisce in proporzione allo schermo. Su tablet, monitor, un account con la barra di Home Assistant e uno senza, la disposizione è identica: cambia solo la grandezza di tutto. Se le proporzioni dello schermo sono diverse restano delle fasce vuote ai lati (o sotto), mai card tagliate o spostate.
- **Una sola disposizione, sul server**: la disposizione delle card è unica per dashboard e uguale per tutti i dispositivi e gli account. In modifica si salva da sola; gli altri dispositivi la adottano da soli (all'apertura, quando ci torni e ogni 30 secondi) senza ricaricare la pagina. Il telefono in verticale continua a ricavare la sua dalla stessa disposizione e non la modifica.
- Trascinare e ridimensionare le card funziona alla stessa maniera a qualsiasi ingrandimento.

### Tolto

- «Salva la disposizione di questo dispositivo», «Copia da un altro dispositivo» e il nome del dispositivo: non servono più. Resta un solo pulsante, «Ripristina disposizione», che la cancella per tutti e le card si risistemano da sole (lo schermo da cui lo premi diventa il riferimento).
- Gli avvisi «alcune card sono state nascoste / sotto lo schermo».

## [3.2.10]

- Home Assistant 2026.12 ha chiuso il comando `supervisor/api` agli utenti non amministratori: la card delle Plance dava «WS: unauthorized | REST: HTTP 401». Ora usa `supervisor/ingress/session` e `supervisor/ingress/validate_session` con il nome dell'add-on (`local_dashboard_mag`, scritto anche nella card al momento della pubblicazione); resta la via di prima per le versioni più vecchie.
- Disposizione condivisa: se sul server non ce n'è ancora una (dashboard sistemata prima della 3.2.8), la prima che apre la dashboard con le card già posizionate la rende quella di tutti; gli altri account e dispositivi la adottano da soli.

## [3.2.9]

### Novità

- **Disposizione sempre allineata**: mentre sposti o ridimensioni le card in modifica, la disposizione si salva da sola sul server (non serve premere «Fatto»). Gli altri dispositivi la adottano da soli all'apertura, quando ci torni sopra e ogni 30 secondi, e poi restano così.
- **Immagini card**: la sfumatura bianca a sinistra torna a metà come nella 3.2.6.

## [3.2.8]

### Novità

- **Disposizione delle card condivisa**: quando esci dalla modifica, la disposizione (posizioni e dimensioni delle card) si salva sul server come disposizione della dashboard. Ogni altro dispositivo o browser la adotta da solo al prossimo caricamento e poi resta così finché non la modifichi tu. Non serve più copiarla a mano da un dispositivo all'altro (restano «Salva», «Copia» e «Ripristina disposizione» in Impostazioni → Interazione e tablet).

## [3.2.7]

### Novità

- **Scelta della foto dalla libreria su qualsiasi card**: in Aspetto → «Immagine della libreria» ci sono le anteprime di tutte le foto (striscia LED, lampadario, piantana, tapparella, porta, garage, termostato, scene…). Si tocca la foto e la card la usa, cambiando da sola con lo stato. Vale per ogni tipo di card, non solo luci, tapparelle, pulsanti e termostati.

### Correzioni

- La scelta manuale della foto non veniva salvata sulle card luce, tapparella e pulsante: ora sì.

## [3.2.6]

### Correzioni

- **Immagini card**: la sfumatura bianca a sinistra della foto è più piccola; il nome resta leggibile grazie a un leggero alone.
- **Immagini card**: nelle card quadrate basse la scritta usciva sotto il riquadro; ora il riquadro segue il contenuto e la scritta resta dentro.
- Le card chiamate «Entrata» ora usano l'immagine dell'ingresso.
- Se una card ha un suo vecchio sfondo ma esiste l'immagine della libreria, vince la libreria (per tenere il vecchio sfondo: Aspetto → Immagine della libreria → «Nessuna»).

## [3.2.5]

### Correzioni

- **Immagini card**: la foto occupa più spazio nella card (meno parte bianca) e c'è un velo chiaro a sinistra, così il nome resta leggibile anche sulle foto scure.

## [3.2.4]

### Novità

- **Immagini card incluse per tutti i tipi**: l'add-on porta già le foto per striscia LED, lampadario, lampada, piantana, tapparella, porta, garage, termostato (spento/caldo/freddo) e le scene (ingresso, uscita, riposino, buongiorno, buonanotte, pulizie), acceso/spento. Si cambiano da sole con lo stato; non serve caricare nulla.

## [3.2.3]

### Novità

- **Immagini card già incluse**: l'add-on porta con sé le immagini (cartella `public/card-art-default`, senza sfondo): non serve più caricarle per ogni cliente. Ora c'è la striscia LED (acceso/spento); le altre si aggiungono allo stesso modo. Quelle caricate in Impostazioni → Immagini card sostituiscono quelle incluse.

## [3.2.2]

### Correzioni

- **Calendario nello smart stack**: ora mostra solo la data (come la card singola) invece degli appuntamenti. Nelle opzioni della card dentro lo stack si può scegliere «Data» o «Appuntamenti», con ora e prossimo evento.
- **Immagini card**: il caricamento dava «permission denied, mkdir /media/card-art». Ora le immagini si salvano in `/data/card-art` (cartella dell'add-on, conservata negli aggiornamenti).

## [3.2.1]

### Novità

- **Disposizione delle card per dispositivo** (Impostazioni → Interazione e tablet → «Disposizione delle card»): le posizioni delle card restano salvate in ogni dispositivo, perché ogni schermo ha una misura diversa. Ora puoi salvare la disposizione di un dispositivo sul server (si salva da sola quando esci dalla modifica) e copiarla su un altro con «Copia qui». «Ripristina disposizione» cancella le posizioni salvate su quel dispositivo e le card si rimettono a posto da sole.
- **Smart stack**: ora accetta anche le card Tapparella, Pulsante e Riscaldamento (oltre a quelle di prima).

## [3.2.0]

### Novità

- **Immagini card** (Impostazioni → Immagini card): una libreria con un'immagine per ogni tipo di card e per ogni stato. Luci (generica, striscia LED, lampadario, piantana, lampada) accese/spente; tapparelle, porte e garage aperti/chiusi; termostati spento/caldo/freddo; scene (ingresso, uscita, riposino, buongiorno, buonanotte, pulizie) attive/inattive. Le carichi una volta sola e tutte le card dello stesso tipo le usano da sole, cambiando con lo stato. Le card si riconoscono dal tipo e dal nome (es. «Striscia LED cucina», «Tapparella sala», «Buonanotte»); nelle opzioni della card (Aspetto) si può scegliere a mano il tipo o spegnere l'immagine. Una card con un suo sfondo usa quello.
- I file stanno nella cartella `card-art` dentro `media` (si possono anche copiare a mano, con nomi come `striscia-on.png`, `tapparella-chiusa.png`, `termostato-caldo.png`).

## [3.1.9]

### Novità

- **Card Riscaldamento, sensore di temperatura per zona**: nelle impostazioni della card, sotto ogni zona, scegli il sensore di temperatura della stanza. Serve per valvole, interruttori e pavimenti che non comunicano la temperatura. Con «automatico» resta la temperatura della zona, se c'è.

## [3.1.8]

### Novità

- **Card Riscaldamento**: su ogni zona si vede la temperatura reale della stanza (in grande, a destra di acceso/spento), anche con «mostra stato» disattivato. Sotto resta la temperatura impostata.

## [3.1.7]

### Corretto

- **Musica, gruppi di altoparlanti**: il tasto «Gruppo» nel selettore altoparlanti ora usa direttamente Music Assistant (come nella sua app) invece di dipendere dalle entità di Home Assistant, quindi compare e funziona per tutti gli altoparlanti. Tocchi un altoparlante per controllarlo, «Gruppo» lo aggiunge a quello attivo, «Raggruppati» lo toglie. Se Music Assistant rifiuta il comando, prova ancora con Home Assistant e mostra l'errore se fallisce anche quello.

## [3.1.6]

### Novità

- **Pagina «Personalizza»** (tasto con la tavolozza nella barra, accanto a Home, Stanze e Musica): raccoglie la Personalizzazione (tema chiaro/scuro/sistema, colore, stile delle card, sfondo anche separato per chiaro e scuro) e tutto il Salvaschermo, che spariscono dalle Impostazioni. Funziona anche con la modalità cliente (PIN) e la modalità tablet, senza entrare nelle Impostazioni: le altre modifiche restano bloccate dal PIN.
- **Sfondo con immagine**: nel tema chiaro il velo bianco sopra l'immagine passa dall'85% al 50%, come il velo scuro, così l'immagine si vede con la stessa nitidezza nei due temi.
- **Card Riscaldamento**: un solo strato di vetro, uguale alle altre card.

## [3.1.5]

### Novità

- **Card «Riscaldamento»**: una sola card con tutte le zone (riscaldamento a pavimento e termosifoni). Ogni zona ha un disegno animato e mostra se è accesa, in attesa, spenta o non disponibile, con temperatura attuale e impostata. In alto un riepilogo «X di Y accesi». Funziona con termostati, interruttori, valvole e sensori on/off. Gli split restano alla card Clima. Si aggiunge da «Aggiungi tessera». Nelle impostazioni scegli la grandezza delle zone (piccola, media, grande), se mostrare o nascondere stato e temperature, e la larghezza della card; l'altezza si adatta da sola.


## [3.1.4]

### Correzioni

- **Modalità tablet**: se il pulsante Impostazioni è nascosto, 5 tocchi veloci sull'orologio in alto aprono le Impostazioni (con la modalità cliente attiva si chiede il PIN).

## [3.1.2]

### Correzioni

- La card delle Plance si aggiorna da sola: l'indirizzo della risorsa cambia quando cambia la card, così Home Assistant non usa più la copia vecchia in cache.

## [3.1.1]

### Correzioni

- La card delle Plance chiede la sessione a Home Assistant come fa il pannello (WebSocket), con la via REST di riserva, e in caso di errore ne mostra il motivo.

## [3.1.0]

### Novità

- **Pubblica in Plance**: in Impostazioni → Informazioni, ogni dashboard ha il pulsante **Pubblica in Plance**. L'add-on crea da solo una plancia di Home Assistant (a tutto schermo) che mostra quella dashboard. Imposti la plancia come predefinita (Impostazioni → Plance → ⋮ → Imposta come predefinita) e l'app Home Assistant di telefono e tablet parte direttamente da lì. **Aggiorna** rifà la plancia, **Rimuovi** la toglie.
- Per funzionare l'add-on include una piccola card (`dashboard-mag-card`) che chiede a Home Assistant la sessione Ingress e la rinnova ogni minuto. Non serve HACS: all'avvio viene copiata in `www` e registrata come risorsa.
- Richiede una riga nel `config.yaml` dell'add-on: `- homeassistant_config:rw` sotto `map:`.

## [3.0.1]

### Cambiato

- **Schermo intero**: il pulsante non è più nella barra di navigazione. Si trova solo in Impostazioni → Interazione e tablet, quindi con la modalità cliente attiva serve il PIN per attivarlo e per uscirne dal pulsante (restano validi i gesti del tablet).

## [3.0.0]

### Novità

- **Modalità cliente con PIN, sul server**: scegli un PIN in Impostazioni → Interazione e tablet. Con il PIN attivo, Impostazioni e modifica di dashboard, stanze, Energia e famiglia chiedono il PIN **su tutti i dispositivi**, e il server rifiuta qualsiasi modifica alla configurazione senza sblocco (non basta più `?kiosk=off` né cancellare i dati del browser). Dopo lo sblocco il dispositivo resta aperto 2 ore o fino a che premi il lucchetto nella barra. Luci, tapparelle, musica e le altre card funzionano normalmente. Sostituisce il vecchio codice salvato nel browser.
- **Schermo intero**: pulsante nella barra che nasconde la barra superiore di Home Assistant (dove il browser lo consente).
- **Esporta e importa**: in Impostazioni → Informazioni, un file con dashboard, stanze, pagina Energia e piantina 3D, da ripristinare anche su un'altra installazione.
- **Piantina 3D in qualità bassa** (per dispositivo): toglie ombre e bordi levigati per i tablet lenti. Anche con `?quality3d=low`.
- **Telefono**: su schermi stretti la barra di navigazione va in basso in automatico (si può cambiare nelle impostazioni).
- La versione mostrata in Informazioni è ora quella corretta.

### Pulizia

- Tolte pagine di prova e segnaposto (`/dev`, `/devices`, `/reports`), circa 340 testi inutilizzati, il vecchio codice di modifica salvato nel browser e file di documentazione e rilascio del progetto originale.
- Documentazione aggiornata: modalità cliente, schermo intero, esportazione, backup di Home Assistant.

## [2.0.0]

### Novità

- **Piantina in vero 3D (WebGL)**: luci e ombre reali, materiali (parquet, piastrelle, prato, vetro), pareti che si abbassano dal lato da cui guardi, finestre che si illuminano, tapparelle visibili sulle finestre. Se il dispositivo non supporta WebGL si usa il disegno isometrico semplice.
- **Mobili singoli**: ogni stanza ha i suoi mobili (divano, TV, letto, armadio, cucina, vasca, auto, alberi, laghetto... 31 tipi). Da Impostazioni → Energia puoi aggiungerli, **spostarli trascinandoli**, **ruotarli di 90°**, toglierli o tornare all'arredo predefinito.
- **Vista scelta da te**: giri la casa nell'anteprima e premi "Usa questa vista nella pagina Energia". Nella pagina Energia la piantina resta fissa; il tocco su una stanza apre la stanza o accende/spegne le luci.
- La dimensione (40%–300%) ora avvicina o allontana la telecamera.
- Aggiunta la libreria Three.js (serve al ricostruire l'app: viene scaricata da sola).

## [1.4.0]

### Novità

- **Stanze ruotabili**: nell'editor della piantina, pulsante **Ruota 90°**. La stanza gira insieme ai suoi mobili; se non c'è spazio per girare il perimetro, gira solo l'arredo.
- **Più grafica 3D**: terreno con ombra sotto la casa, porte, ombre morbide lungo le pareti, mobili con più dettagli (divano con cuscini, TV, letto con testiera e comodini, cucina con piano cottura, vasca con acqua, auto nel garage, alberi, laghetto, tavolino sul balcone, lavatrice, caldaia...). Quando una TV/lettore sta riproducendo, lo schermo si illumina.
- In modifica compare la griglia completa, così puoi mettere le stanze dove vuoi.

## [1.3.0]

### Novità

- **Piantina 3D migliorata**: pavimenti (parquet, prato, piastrelle), finestre, mobili in più, tapparelle che coprono la finestra in base a quante sono aperte.
- **Ogni stanza mostra**: luci accese, consumo, temperatura, **umidità**, **clima** (riscalda / raffredda), **tapparelle** (aperte/chiuse) e **musica/TV** in riproduzione.
- **Entità per stanza**: luci, tapparelle, media, clima, temperatura, umidità, consumo. Se colleghi un clima, temperatura e umidità vengono letti da lì.
- **Dimensione regolabile**: da 40% a 300%, con cursore e pulsanti più/meno.
- **Tutte le modifiche sono nelle Impostazioni → Energia** ("Piantina 3D della casa"). Nella pagina Energia la piantina è fissa e non si può modificare.

## [1.2.0]

### Novità

- **Pagina Energia – Piantina 3D**: al posto della villa c'è una piantina isometrica a un solo piano. Aggiungi o togli le stanze da un elenco pronto (cucina, bagno, living, camera da letto, cameretta, giardino, balcone, garage, lavanderia, locale tecnico), le sposti e le ridimensioni a piacere. Ogni stanza mostra luci accese, consumo (W) e temperatura; al tocco apre la stanza. Pulsanti **Modifica** e **Piantina** nella pagina Energia.
- **Card Rifiuti**: se lo stesso giorno ci sono due ritiri (es. Umido e Vetro e Lattine) vengono mostrati insieme.
- **Icone nelle card**: l'icona scelta ora viene usata davvero in Pulsante, Tapparella, Luce e Persona. Nelle card che non supportano l'icona la scelta è nascosta.
- Nome "Dashboard MAG" al posto di "Dashboard Builder" nei testi rimasti (autorizzazione Home Assistant, log di avvio).

## [1.1.0]

### Novità

- **Sfondi per ogni card**: scegli foto, PNG, GIF animate, WebP o SVG da mettere dietro qualsiasi card (anche meteo, clima, media, ecc.), sempre in background. Si può impostare un'immagine diversa per stato (acceso / spento / aperto / a casa...). Pulsante **Aspetto** nella finestra di modifica della card.
- **Libreria immagini**: carichi una volta le immagini e le riusi ovunque (sfondi e icone).
- **Tutte le icone**: ogni icona Lucide (circa 1400) è disponibile in tutte le card e nelle stanze, con ricerca. Puoi usare anche una tua immagine come icona.
- **Stanze**: il selettore icone ora mostra tutte le icone, non più solo 8.
- **Card Rifiuti**: ridimensionabile molto più piccola (e più grande).
- **Card Calendario**: mostra solo la data (giorno, mese, giorno della settimana) leggendo il sensore calendario; la vista con gli eventi resta disponibile.
- **Barra di navigazione**: scegli se metterla a sinistra, a destra, in alto o in basso (Impostazioni → Interazione e tablet).
- **Dashboard separate per tablet**: crea più dashboard (anche duplicando una esistente), scegli quale mostra ogni tablet e copia un link dedicato da aprire su un altro dispositivo. La scelta è per dispositivo.
- **Modalità tablet**: nasconde il pulsante Impostazioni dalla barra.

### Note

- Aggiornare da 1.0.x richiede il normale passaggio **Aggiorna** di Home Assistant (che ricompila l'app): i dati, le card e le immagini restano.

## [1.0.0]

Prima versione di Dashboard MAG, basata su [Home Assistant Dashboard Builder](https://github.com/hiddevanbrussel/Dashboard-Home-Assistant) 0.5.11 di Hidde van Brussel (GPL v3).

### Modificato

- Interfaccia solo in italiano: inglese e olandese rimossi, con il selettore della lingua.
- Rimossa la password della dashboard: l'accesso passa da Home Assistant (Ingress) e la porta 3000 non serve più.
- Add-on compilato in locale dai sorgenti (nessuna immagine precompilata).
- Documentazione riscritta in italiano.

### Aggiunto prima della 1.1.0 (senza cambio di numero di versione)

- Logo e icone di MAG Smart Home (add-on e app sul tablet).
- Card **Tapparella** (come la card Luce, per le entità `cover`), con layout «Con tasti» (cursore e Su/Stop/Giù) e «Azione al tocco»; la stessa «Azione al tocco» (accendi/spegni oppure apri i controlli) è sulla card Luce.
- Card **Pulsante / Script** (script, pulsanti e scene).
- **Stile delle card** (grigio o bianco), uguale per tutte.
- Su tutte le card: dimensione regolabile, stato nascosto salvo scelta, condizioni più flessibili per le pillole e **condizioni di visibilità** per card e pillole. La card Persona ha lo stesso aspetto delle altre.
- Card Rifiuti: legge il suo sensore («Oggi: / Domani: …»).
- Salvaschermo: i due punti nell'orologio e la scelta del suo colore; caricamento delle foto dalle Impostazioni nella cartella `/media/screensaver` di Home Assistant; ritorno alla home all'avvio, senza più il 404.
- Pagina Energia: frasi tradotte in italiano e immagine della casa corretta.
