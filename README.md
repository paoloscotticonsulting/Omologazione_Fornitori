# Omologazione fornitori – Chromavis

Portale Astro su Cloudflare Workers con database D1. Gli allegati vanno su SharePoint e le e-mail partono da una casella Microsoft 365 tramite Microsoft Graph.

## Requisiti

- Node.js 22 o superiore e un account Cloudflare con Workers e D1.
- Un'app registration in Entra ID, usata sia per l'accesso del personale Chromavis sia per Graph.
- Un sito SharePoint con la raccolta documenti dove creare le cartelle dei fornitori.

## 1. Database D1

```bash
npm install
npx wrangler d1 create omologazione-fornitori
```

Il database `omologazione-fornitori` è già configurato in `wrangler.jsonc` (ID `e4283524-873c-4b8a-8bb4-e39bdeca6f3f`). Applica schema e dati iniziali:

```bash
npm run db:migrate:remote
```

`migrations/0002_seed.sql` carica:

- le sezioni;
- l'utente amministratore `paolo.scotti@chromavis.com`;
- le 13 tipologie fornitore del procurement (RAW_MATERIALS ha l'etichetta `MATPRIME`, SUBCONTRACTORS l'etichetta `SUBCONTRACTOR`);
- le 142 domande del questionario con i testi informativi.

`migrations/0005_rinnovo_documenti.sql` aggiunge versioni e verifica dei documenti rinnovati e lo storico degli avvisi. `migrations/0004_valutazione_sezioni.sql` aggiunge responsabili e valutazioni di sezione. `migrations/0003_tipologie_e_certificati.sql` aggiorna i database inizializzati con la versione precedente del seed. Su un'installazione nuova non cambia nulla.

Il seed si rigenera con `python3 scripts/build_seed.py`, ma serve solo per l'installazione iniziale: dopo, le domande si gestiscono dall'area admin.

## 2. App registration Entra ID

**Autenticazione**

- Piattaforma *Web*, redirect URI `https://<dominio-portale>/auth/microsoft/callback`. Per i test locali aggiungi anche `http://localhost:8787/auth/microsoft/callback`.
- Crea un *client secret*.

**Permessi delegati** (accesso del personale): `openid`, `profile`, `email`.

**Permessi applicativi** (con consenso amministratore):

| Permesso | Uso |
|---|---|
| `Mail.Send` | Invio di OTP e inviti dalla casella di servizio. Limitalo alla sola casella `noreply.analytics@chromavis.com` con una *Application Access Policy* o con RBAC for Applications di Exchange Online. |
| `Sites.Selected` | Lettura e scrittura sul solo sito SharePoint del portale. L'accesso al sito va concesso esplicitamente (vedi sotto). |

**Concessione del sito** (una volta, da un amministratore). Con Graph:

```
POST https://graph.microsoft.com/v1.0/sites/{site-id}/permissions
{ "roles": ["write"], "grantedToIdentities": [{ "application": { "id": "<client-id>", "displayName": "Omologazione fornitori" } }] }
```

Per ricavare l'ID del sito:

```
GET https://graph.microsoft.com/v1.0/sites/chromavis.sharepoint.com:/sites/<nome-sito>
```

## 3. Configurazione

Le variabili si impostano in `wrangler.jsonc`:

| Variabile | Descrizione |
|---|---|
| `PORTAL_URL` | Indirizzo pubblico del portale (es. `https://omologazione-fornitori.<account>.workers.dev`), usato nei link delle mail del controllo giornaliero. |
| `MAIL_SENDER` | Casella mittente; oggi `procurement@chromavis.com`. |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` | Dati dell'app registration. |
| `SP_SITE_ID` | ID del sito SharePoint. |
| `SP_DRIVE_ID` | Facoltativo: una raccolta documenti diversa da quella predefinita del sito. |
| `SP_BASE_FOLDER` | Cartella che contiene le cartelle dei fornitori; viene creata se manca. |
| `OTP_TTL_MIN`, `OTP_MAX_ATTEMPTS`, `SESSION_HOURS`, `MAX_UPLOAD_MB` | Parametri di accesso e caricamento. |

Il segreto non va nel file:

```bash
npx wrangler secret put ENTRA_CLIENT_SECRET
```

## 4. Pubblicazione

```bash
npm run deploy
```

## Sviluppo locale

```bash
cp .dev.vars.example .dev.vars      # DEV_MAIL_LOG=1: le e-mail finiscono nel log invece di partire
npm run db:migrate:local
npm run preview                     # build + wrangler dev su http://localhost:8787
```

Con `DEV_MAIL_LOG=1` il codice OTP compare nel terminale. Senza SharePoint configurato il caricamento degli allegati restituisce un errore.

## Importazione della vecchia gestione (Oracle)

Una tantum, dopo aver pubblicato questa versione.

1. **Migrazione**: `npm run db:migrate:remote` (applica `0006_vecchia_gestione`: tabelle della gestione precedente, impostazioni, 9 tipologie Oracle mancanti).
2. **Dati**: genera l'SQL dalle tre estrazioni (serve `pip install openpyxl`) e caricalo su D1:
   ```
   python3 scripts/import_vecchia_gestione.py Fornitori.xlsx Doc_scad.xlsx File.xlsx out
   npx wrangler d1 execute omologazione-fornitori --remote --file=out/import_vecchia_gestione.sql
   ```
   L'SQL si può rilanciare: fornitori, contatti e documenti già importati vengono saltati.
   Controllo: fornitori importati senza accesso (es. e-mail già usata da un fornitore del portale)
   `npx wrangler d1 execute omologazione-fornitori --remote --command "SELECT id, name FROM suppliers s WHERE legacy_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM supplier_contacts c WHERE c.supplier_id = s.id)"`
3. **Archivio file**: estrai i blob da `XXC.XXC_DOC_X_FORNITORE_OF` in un'unica cartella, con nome `ID_FORNITORE_OF@FILENAME`
   (es. `archivio\124@ALSCO.zip`; va bene anche una sottocartella per ID). Imposta nel Worker il secret `IMPORT_TOKEN` (stringa casuale di almeno 24 caratteri), poi:
   ```
   python scripts/carica_archivio.py --url https://chromavis-suppliers.com --token <IMPORT_TOKEN> --dir C:\archivio
   ```
   I file vanno nella cartella SharePoint del fornitore, sottocartella «Gestione precedente». Esito in `carica_archivio_esito.csv`;
   si può rilanciare. Limite 95 MB per file (oltre, caricarlo a mano). Finita l'importazione elimina il secret `IMPORT_TOKEN`:
   senza il secret l'API di caricamento è spenta.
4. **Avvisi**: in *Rinnovi documenti* il flag «Abilita invio scadenze fornitori importati» (spento all'avvio, migrazione 0008) attiva gli avvisi per tutti i documenti della vecchia gestione con scadenza (60, 30, 7 giorni e scadenza), al fornitore e ai responsabili della sezione del tipo documento (`legacy_doc_types.section_code`, migrazione 0007; senza sezione: amministratori). Prima di attivarlo le scadenze si correggono dalla scheda fornitore, riquadro «Gestione precedente». I fornitori importati non invitati al nuovo questionario risultano completi al 100% e non vedono la scheda Questionario.

I documenti della vecchia gestione stanno nella tabella `files` con codice `VG-xx` (tipi in `legacy_doc_types`) e usano
lo stesso flusso di rinnovo dei documenti del portale. I file originali sono in `legacy_files`.

## Come funziona

### Accesso

**Fornitori: e-mail e OTP.**

- Ricevono il codice solo gli indirizzi presenti in anagrafica (fino a due per fornitore) e solo dopo l'invio dell'invito.
- Tutti gli altri indirizzi vedono «Utente non autorizzato» e non ricevono nulla.
- Il codice ha 6 cifre, vale 10 minuti e ammette 5 tentativi; si possono chiedere al massimo 3 codici ogni 15 minuti.

**Personale Chromavis: login Microsoft.** Entra solo chi è presente in *Utenti e ruoli*.

- Gli amministratori gestiscono fornitori, questionario, sezioni, tipologie e utenti, e approvano o respingono.
- Gli altri utenti consultano, esportano, prendono in carico e chiedono integrazioni.

### Valutazione per sezione

- In *Utenti e ruoli* ogni utente può essere flaggato come **responsabile** di una o più sezioni principali (FIN, CSR, HR, HSE, REG, QA, LEGAL).
- Quando un fornitore completa una sezione al 100% (domande obbligatorie visibili), parte una mail ai responsabili di quella sezione con il link alla valutazione. Se la sezione non ha responsabili, la mail va agli amministratori. La mail parte una sola volta, e di nuovo solo dopo una riapertura.
- I responsabili della sezione e gli amministratori la valutano dalla pagina *Risposte e valutazione*: **Approvato**, **Approvato con deroga**, **Non approvato**. La nota è obbligatoria per deroga e non approvazione.
- Una sezione valutata non è più modificabile dal fornitore. **Riapri al fornitore** annulla la valutazione, rimette il fornitore in «Richiesta integrazione» e gli invia la nota per mail.
- Quando tutte le sezioni assegnate sono valutate, l'esito del fornitore si calcola da solo: almeno una sezione non approvata → **Non approvato**; altrimenti almeno una con deroga → **Approvato con deroga**; altrimenti **Approvato**.
- Nel cruscotto, accanto alla barra di avanzamento, ogni sezione mostra la percentuale e il colore dell'esito: azzurro in corso, verde approvata, giallo con deroga, rosso non approvata.

### Rinnovo dei documenti in scadenza

- Ogni mattina alle 7 (cron `0 6 * * *` UTC in `wrangler.jsonc`, gestito da `src/worker.ts`) il portale controlla i documenti in vigore con data di scadenza.
- A **60, 30 e 7 giorni** dalla scadenza e **il giorno della scadenza** manda una mail al fornitore (nella sua lingua) con l'elenco dei documenti da rinnovare, e una mail ai responsabili della sezione a cui appartiene ogni documento (agli amministratori se la sezione non ha responsabili). Ogni soglia viene inviata una sola volta; se un giorno il controllo non parte, recupera al giorno successivo.
- I link delle mail del controllo usano `PORTAL_URL` (in `wrangler.jsonc`): **va compilato** con l'indirizzo pubblico del portale, altrimenti gli avvisi non partono.
- Il fornitore, dalla pagina **Documenti**, vede tutti i suoi documenti con lo stato (valido, in scadenza, scaduto) e carica la nuova versione con la nuova data. Funziona sempre, anche con il questionario chiuso o le sezioni già valutate.
- La nuova versione resta **da verificare**: il responsabile riceve la mail e la conferma o la rifiuta da *Admin › Rinnovi documenti*. Confermata, sostituisce la precedente, che resta in archivio; rifiutata, il fornitore riceve il motivo per mail e può ricaricarla. La valutazione della sezione non cambia.
- Un documento scaduto e non rinnovato viene solo segnalato: badge rosso nel cruscotto, elenco nella pagina *Rinnovi documenti*. L'esito dell'omologazione non cambia.
- Gli amministratori possono lanciare il controllo a mano con **Esegui ora il controllo scadenze**. In locale si prova con `curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=0+6+*+*+*"` (wrangler dev con `--test-scheduled`).

### Stati

| Stato | Quando |
|---|---|
| Da invitare | Fornitore inserito, invito non ancora inviato. |
| Invitato | Invito inviato. |
| In compilazione | Il fornitore ha iniziato a rispondere. |
| Inviato | Il fornitore ha inviato il questionario. |
| In revisione | Un utente Chromavis lo ha preso in carico. |
| Richiesta integrazione | Riaperto da Chromavis; la nota viene inviata per e-mail al fornitore. |
| Approvato / Approvato con deroga / Non approvato | Calcolato in automatico quando tutte le sezioni sono valutate. |

Dopo l'invio il fornitore non può più modificare le risposte: solo un utente Chromavis può riaprire il questionario.

### Eliminazione di un fornitore

Dalla scheda del fornitore (riquadro *Elimina fornitore*, solo amministratori) si cancella definitivamente il fornitore scrivendo la ragione sociale per conferma. Il portale elimina prima la cartella SharePoint con tutti gli allegati (finisce nel cestino del sito), poi in un'unica operazione tutti i dati nel database: anagrafica, contatti e sessioni, codici OTP, risposte, allegati, valutazioni delle sezioni, avvisi di scadenza e storico. Se SharePoint non risponde non cancella nulla.

### Versioni del questionario

Quando parte l'invito, il fornitore riceve una fotografia del questionario in quel momento (tabella `snapshots`). Le modifiche successive valgono solo per i nuovi inviti.

### Regole delle domande (Admin › Questionario)

- **Flag IT / EN**: la domanda compare ai fornitori di quella lingua.
- **Etichette tipologia** (es. `MATPRIME`, `SERVIZI`, `SUBCONTRACTOR`): la domanda compare solo ai fornitori la cui tipologia ha la stessa etichetta. Le etichette si assegnano in *Tipologie fornitore*.
- **Visibile se**: fino a tre condizioni in AND su risposte precedenti, ad esempio `CSR-001 è uguale a SI`.
- **Sottosezioni** (*Sezioni*): nascondono un intero gruppo di domande. Esempio: Ambiente è visibile solo se `HSE-001` è diverso da `SI`.
- **Testo informativo**: compare al fornitore con l'icona «?».
- **Certificati**: quando la risposta alla domanda sulla certificazione è SÌ il certificato è obbligatorio; con NO la data prevista è facoltativa.
- **Allegati**: chiedono la data di scadenza (disattivabile per singola domanda) e rifiutano documenti già scaduti.
- **Domande non più necessarie**: si disattivano senza cancellarle, così le risposte già date restano leggibili.

### Allegati su SharePoint

La struttura delle cartelle è `<SP_BASE_FOLDER>/<Ragione sociale> (<id>)/<SEZIONE>/<CODICE>_<nome file>`.

La cartella del fornitore viene creata quando lo si inserisce, oppure al primo caricamento. I download passano dal portale, che controlla i permessi.

### Export e statistiche

- **Export Excel del singolo fornitore**: anagrafica e risposte.
- **Export Excel globale**: fornitori, risposte e allegati con le scadenze.
- **Riepilogo risposte**: stampabile o salvabile in PDF.
- **Statistiche**: stati, tipologie, tempi medi e documenti in scadenza entro 90 giorni.

## Da completare

- **Etichetta `SERVIZI`**: la assegna il procurement alle tipologie che svolgono servizi in appalto presso Chromavis (*Admin › Tipologie fornitore*). Finché nessuna tipologia la ha, le quattro domande HSE sugli appalti non compaiono a nessuno.
- **Testo introduttivo**: rivedere quello dell'area fornitore (`src/lib/i18n.ts`).
- **Seconda fase in inglese**:
  - testi delle domande e dei testi informativi in admin;
  - verifica dei testi dell'interfaccia in `src/lib/i18n.ts`;
  - Modello 231 in inglese (campo «Documento da scaricare (EN)» della domanda LEGAL).
