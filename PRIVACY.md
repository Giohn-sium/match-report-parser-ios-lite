# Informativa su Dati e Privacy — referto-s4y-open

Questo documento descrive in modo trasparente come **referto-s4y-open** tratta immagini, file PDF, chiavi API e credenziali sul dispositivo dell'utente e verso i servizi esterni necessari al funzionamento.

---

## 1. Architettura "Zero-Backend"
- L'applicazione viene eseguita interamente **sul dispositivo dell'utente** (React Native / Expo).
- L'autore del codice **non raccoglie, non riceve e non conserva** alcun dato personale, immagine, referto, log di utilizzo, indirizzo IP, chiave API o credenziale.
- Non sono presenti SDK pubblicitari, tracciamenti o servizi di telemetria di terze parti.

## 2. Dati salvati sul dispositivo
Tramite `expo-secure-store` (che utilizza **iOS Keychain** su iPhone/iPad e **Android Keystore** su Android), vengono salvati esclusivamente in locale:
- **OpenRouter API Key** (inserita dall'utente nelle Impostazioni);
- **Credenziali Sinfonia4You** (*facoltative*, inserite dall'utente per l'accesso automatico nella WebView);
- **Preferenze predefinite di referto** (durata intervallo, svolgimento, misure d'ordine, ambulanza).

Le immagini, i PDF e i dati estratti della singola gara restano nella memoria temporanea della sessione app (e nella cache file temporanea di Expo al caricamento) finché l'app resta aperta e vengono persi alla chiusura dell'app.

## 3. Flussi di rete verso servizi esterni

L'app comunica via HTTPS solo con i seguenti endpoint tecnici:

1. **`https://openrouter.ai/api/v1/chat/completions` (OpenRouter)**
   - **Dati trasmessi**: le 4 immagini JPEG dei documenti caricati (Mod. 2, Distinta Casa, Distinta Fuori, Taccuino) e i prompt tecnici di estrazione strutturata JSON, autenticati con la chiave API personale dell'utente.
   - **Modelli utilizzati**: esclusivamente modelli `:free` configurati in `src/services/openRouterExtractor.ts`.
   - **Nota importante sui tier gratuiti**: alcuni provider upstream associati ai modelli `:free` su OpenRouter possono conservare temporaneamente o utilizzare i payload in base alle impostazioni privacy dell'account OpenRouter. Si raccomanda di controllare le opzioni di *Data Privacy / Prompt Logging* sul proprio profilo OpenRouter (`https://openrouter.ai/settings/privacy`) prima dell'uso con documenti contenenti dati reali.

2. **`https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/...` (solo in caso di upload PDF)**
   - **Dati trasmessi**: semplice richiesta GET per scaricare lo script client-side `pdf.js` nella WebView nascosta (`PdfRasterizerWebView.tsx`).
   - La conversione del PDF in JPEG avviene interamente **in locale** nella memoria del browser interno del telefono; il file PDF non viene mai caricato su jsDelivr.

3. **`https://servizi.aia-figc.it/...` (Portale Sinfonia4You AIA/FIGC)**
   - La compilazione della bozza e il caricamento degli allegati (Mod. 2, Distinta Casa, Distinta Fuori — **escluso** il Taccuino) avvengono direttamente tra il dispositivo dell'utente e il portale ufficiale Sinfonia4You attraverso la sessione WebView autenticata dall'utente.
   - L'automazione salva unicamente la bozza e non invia mai il referto al Giudice Sportivo (`Invia al G.S.`).

## 4. Avvertenza GDPR e Dati dei Tesserati
Le distinte di gara e il Mod. 2 contengono dati personali di calciatori e dirigenti (nome, cognome, data di nascita, codice di tesseramento o numero di documento d'identità).
L'utente finale che compila, installa e utilizza l'applicazione è l'unico responsabile della scelta del provider AI, della configurazione delle relative opzioni di riservatezza e del rispetto del **Regolamento (UE) 2016/679 (GDPR)** e delle disposizioni federali AIA/FIGC applicabili.

## 5. Cancellazione dei dati salvati
Puoi eliminare in qualsiasi momento la chiave API e le credenziali salvate sul dispositivo:
- aprendo **Impostazioni** dentro l'app, svuotando i relativi campi e premendo **Salva Impostazioni** (che rimuove le voci dal Keychain/Keystore tramite `SecureStore.deleteItemAsync`); oppure
- disinstallando l'app o cancellando i dati dell'app dalle impostazioni del sistema operativo.
