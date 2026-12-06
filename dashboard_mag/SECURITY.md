# Sicurezza

## Segnalare un problema

Scrivi direttamente a MAG Smart Home, senza aprire una segnalazione pubblica. Indica cosa non va, come riprodurlo e la versione (Impostazioni → Info).

## Buone pratiche

- Tieni la dashboard nella rete locale. Non aprire la porta 3000 su internet.
- Per l'accesso diretto dal tablet (porta 3000) imposta `dashboard_password` nelle opzioni dell'add-on.
- Per i clienti attiva la **modalità cliente** (Impostazioni → Interazione e tablet): con il PIN impostato, Impostazioni e modifica delle dashboard sono bloccate lato server su tutti i dispositivi.
- `app_secret` cifra le credenziali salvate, compreso il token di Home Assistant. Se lo lasci vuoto ne viene generato uno automaticamente.
