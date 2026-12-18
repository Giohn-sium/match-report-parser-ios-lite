# referto-s4y-open

Versione **Lite e veloce** (React Native + Expo) dell'assistente arbitrale AIA/FIGC per estrarre automaticamente i dati dai documenti di gara e compilare in bozza il referto su **Sinfonia4You**, **senza API Key di Google** e **senza costi di utilizzo**.

Utilizza modelli AI Vision gratuiti (`:free`) di **OpenRouter** (es. `nvidia/nemotron-3.5-super-vl:free` e fallback `google/gemma-4-31b-it:free`, `google/gemma-4-26b-a4b-it:free`), funziona sia in rete locale sia da smartphone in **4G/5G a PC spento** (se pubblicata sul proprio account Expo EAS).

> **Sicurezza sul portale federale:** l'app salva **esclusivamente bozze** (`Salva Scheda` / `Salva Tutto`) su Sinfonia4You. **Non clicca mai `Invia al G.S.`** né pulsanti di eliminazione: il controllo finale e l'invio restano sempre manuali e sotto la responsabilità dell'arbitro.

---

## Avvio immediato con Expo Go (senza PC)

Se hai già **Expo Go** sul tuo iPhone o Android, inquadra questo **QR Code** con la fotocamera per aprire subito **`referto-s4y-open`** (funziona ovunque, anche in 4G/5G):

<p align="center">
  <img src="./expo-qr.png" alt="QR Code Expo Go - referto-s4y-open" width="240" />
</p>

1. Installa gratuitamente **Expo Go** da App Store o Google Play.
2. Inquadra il QR Code sopra con la fotocamera del telefono e tocca **Apri in Expo Go**.
3. Entra in **Impostazioni** → tocca **`Apri openrouter.ai/keys ↗`** per creare la tua chiave gratuita (`0 €`, nessuna carta di credito) e incollala nell'app.

Link diretto permanente (utile anche per creare un'icona sulla Home con *Comandi Rapidi* su iPhone):
```text
exp://u.expo.dev/c1207aad-9e75-4581-a4ab-495766c6c1b7?channel-name=production&runtime-version=exposdk:58.0.0
```

---

## Come funziona (3 passi)

1. **Passo 1 — Caricamento dei 4 documenti (`UploadScreen`)**
   - Carica **Mod. 2**, **Distinta Casa**, **Distinta Fuori** e **Taccuino Arbitrale** tramite Fotocamera, Galleria foto o File/PDF.
   - Le foto vengono compresse automaticamente sotto `1 MB` (limite di upload di Sinfonia4You).
   - Gli eventuali file PDF vengono convertiti temporaneamente in JPEG tramite `pdf.js` (`PdfRasterizerWebView`) per l'analisi AI Vision, conservando i PDF originali in memoria per allegarli su Sinfonia4You.
   - L'analisi AI esegue **4 chiamate parallele focalizzate** (1 immagine per chiamata) sui soli endpoint `:free` di OpenRouter e poi applica un **incrocio deterministico in TypeScript** per:
     - evitare la confusione tra *N. Matricola FIGC* e *Numero Documento* (`C.I.` / `Tess. LND`);
     - includere nella Lista Gara solo i calciatori e dirigenti effettivamente coinvolti in ammonizioni, espulsioni o sostituzioni;
     - abbinare minuti, recuperi, reti (inclusi rigori `R`) e codici motivo AIA dal Taccuino alle sanzioni del Mod. 2.

2. **Passo 2 — Verifica e Revisione (`ReviewScreen`)**
   - Tutti i campi estratti sono modificabili manualmente: dati gara, risultato, recuperi (`1°T`, `Int.`, `2°T`), liste gara (con filtri Casa/Fuori, ruolo `Cap`/`Vice`, tipo documento `C.I.`, `Tess.`, `Altro`), reti, disciplina (con avviso automatico per inserire la descrizione delle espulsioni) e sostituzioni.

3. **Passo 3 — Compilazione Bozza su Sinfonia4You (`SinfoniaWebViewScreen`)**
   - Apre Sinfonia4You nella WebView integrata, effettua il login (automatico con le credenziali salvate oppure manuale) e compila automaticamente schede e allegati (**Mod. 2 + Distinta Casa + Distinta Fuori**; il Taccuino non viene mai allegato).
   - Salva la bozza finale così che l'arbitro possa controllare tutto e premere manualmente `Invia al G.S.`.

---

## Requisiti per scaricare e utilizzare l'app

### Sul PC (solo per il primo avvio o aggiornamento)
- **Node.js ≥ 18 LTS** e **npm** (incluso in Node.js) — scaricabile da [nodejs.org](https://nodejs.org/)
- **Git** (oppure scarica il repository come ZIP da GitHub)

### Sullo Smartphone (iOS / Android)
- App gratuita **Expo Go** installata da App Store (iPhone/iPad) o Google Play Store (Android), compatibile con **Expo SDK 58**

### Account e Chiavi richiesti
- **Chiave API gratuita OpenRouter (`0 €`, nessuna carta di credito richiesta)**:
  - Creabile su [openrouter.ai/keys](https://openrouter.ai/keys) (nell'app è presente anche il pulsante diretto **`Apri openrouter.ai/keys ↗`** dentro **Impostazioni**).
  - L'app imposta esclusivamente modelli con suffisso `:free` in modo da non generare addebiti.
- **Credenziali Sinfonia4You (AIA/FIGC)**:
  - *Facoltative* per l'accesso automatico: se non le salvi nelle Impostazioni, puoi comunque effettuare il login manualmente direttamente nella schermata WebView.

---

## Installazione e Avvio Rapido

### 1. Scarica il repository e installa le dipendenze
```bash
git clone https://github.com/Giohn-sium/match-report-parser-ios-lite.git
cd match-report-parser-ios-lite
npm install
```
*(In alternativa, scarica lo ZIP da GitHub, estrailo e apri il terminale dentro la cartella.)*

Opzionale — verifica dei tipi TypeScript:
```bash
npm run typecheck
```

### 2. Avvia l'app in locale (con Expo Go)
```bash
npx expo start
```
Inquadra il QR Code mostrato nel terminale con la fotocamera dell'iPhone (o dall'app **Expo Go**) per aprire `referto-s4y-open`.

### 3. (Opzionale) Uso ovunque in 4G/5G a PC spento con Expo Cloud / EAS
Se vuoi aprire l'app dal telefono in trasferta senza avere il PC acceso:
1. Crea un account gratuito su [expo.dev](https://expo.dev/) e collegalo dal terminale:
   ```bash
   npx eas-cli login
   npx eas-cli init
   ```
2. Pubblica un aggiornamento OTA sul branch `production`:
   ```bash
   npx eas-cli update --branch production --environment production
   ```
3. Apri **Expo Go** sul telefono ed esegui l'app dal tuo progetto Expo Cloud personale.

### 4. Configurazione iniziale dentro l'app
1. Tocca **Impostazioni** in alto a destra.
2. Premi **`Apri openrouter.ai/keys ↗`**, genera una chiave gratuita su OpenRouter e incollala nel campo **OpenRouter API Key** (`sk-or-v1-...`).
3. *(Opzionale)* Inserisci Codice Meccanografico e Password Sinfonia4You per l'accesso automatico.
4. Imposta i valori predefiniti (Intervallo, Svolgimento, Misure d'Ordine, Ambulanza) e premi **Salva Impostazioni**.

---

## Struttura essenziale della repository

```text
referto-s4y-open/
├── App.tsx                                # Flusso principale a 3 passi
├── index.ts                               # Entry point Expo
├── app.json                               # Configurazione pubblica Expo
├── eas.json                               # Profili EAS Update/Build
├── package.json                           # Dipendenze essenziali e script
├── tsconfig.json                          # Configurazione TypeScript strict
├── babel.config.js                        # Preset Babel Expo
├── README.md                              # Istruzioni, requisiti e postilla privacy
├── PRIVACY.md                             # Informativa estesa su dati e privacy
├── expo-qr.png                            # QR Code avvio rapido Expo Go
└── src/
    ├── components/
    │   ├── PdfRasterizerWebView.tsx       # Conversione PDF -> JPEG (pdf.js) per Vision AI
    │   └── SettingsModal.tsx              # Impostazioni, link OpenRouter e Keychain
    ├── constants/
    │   └── sinfoniaSchema.ts              # Tabelle ufficiali motivi, ruoli e URL S4Y
    ├── screens/
    │   ├── UploadScreen.tsx               # Passo 1: caricamento foto/PDF
    │   ├── ReviewScreen.tsx               # Passo 2: revisione e modifica completa
    │   └── SinfoniaWebViewScreen.tsx      # Passo 3: automazione WebView in bozza
    ├── services/
    │   ├── fileProcessor.ts               # Camera, Galleria, DocumentPicker e compressione <1MB
    │   ├── openRouterExtractor.ts         # 4 chiamate OpenRouter :free + incrocio TS
    │   ├── secureSettings.ts              # Lettura/scrittura cifrata su expo-secure-store
    │   └── sinfoniaAutomation.ts          # Script DOM injection bozza su Sinfonia4You
    └── types/
        └── referto.ts                     # Definizioni TypeScript del modello dati
```

---

## Postilla: Utilizzo dei Dati e Gestione della Privacy

L'app è progettata con approccio **client-side / zero-backend**:

- **Nessun server intermedio dell'autore**: non esiste alcun server sviluppato o gestito dall'autore dell'app. Nessun dato di gara, foto, PDF, chiave API o credenziale viene inviato o salvato presso l'autore né tracciato con sistemi di analytics o telemetria.
- **Archiviazione locale cifrata**: la tua OpenRouter API Key, le eventuali credenziali Sinfonia4You e le preferenze vengono memorizzate **esclusivamente sul tuo dispositivo** dentro l'area cifrata di sistema (**iOS Keychain / Android Keystore** tramite `expo-secure-store`).
- **Elaborazione immagini via OpenRouter (`:free`)**: quando avvii l'estrazione AI, le 4 immagini compresse dei documenti di gara vengono inviate direttamente dal tuo smartphone via HTTPS all'API di OpenRouter (`https://openrouter.ai/api/v1/chat/completions`) utilizzando la **tua** chiave API personale e i modelli gratuiti selezionati. I provider che offrono endpoint `:free` potrebbero applicare policy proprie di logging o miglioramento del modello in base alle impostazioni del tuo account OpenRouter: prima di caricare documenti reali, **verifica e configura le tue preferenze di privacy** su [openrouter.ai/settings/privacy](https://openrouter.ai/settings/privacy).
- **Documenti PDF e libreria `pdf.js`**: se carichi un PDF, la WebView interna carica la libreria open-source `pdfjs-dist@3.11.174` da `https://cdn.jsdelivr.net/` per convertire il PDF localmente sul dispositivo in JPEG; il file PDF non viene inviato a jsDelivr.
- **Connessione a Sinfonia4You**: la compilazione della bozza avviene direttamente dentro la WebView verso il portale ufficiale `https://servizi.aia-figc.it/...` dal tuo dispositivo.
- **Responsabilità dell'utente e GDPR (Reg. UE 2016/679)**: i referti e le distinte contengono **dati personali e identificativi di tesserati** (nomi, cognomi, date di nascita, numeri di Carta d'Identità o Tessera federale). Chi installa ed esegue l'app agisce in autonomia come titolare/utilizzatore del trattamento sul proprio dispositivo ed è responsabile di verificare la conformità alle policy AIA/FIGC e al GDPR prima di trasmettere documenti a servizi AI esterni.
- **Esclusione di responsabilità**: progetto open-source indipendente, **non affiliato, sponsorizzato o approvato da AIA o FIGC**.

Per tutti i dettagli consulta il file [`PRIVACY.md`](PRIVACY.md).
