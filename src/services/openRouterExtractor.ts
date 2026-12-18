import {
  AMMONIZIONE_CALCIATORI_MOTIVI,
  AMMONIZIONE_DIRIGENTI_MOTIVI,
  ESPULSIONE_CALCIATORI_MOTIVI,
  ESPULSIONE_DIRIGENTI_MOTIVI,
} from '../constants/sinfoniaSchema';
import {
  AppDefaults,
  CaptainRole,
  DisciplinaryCategory,
  DisciplinaryEntry,
  DocSlotKey,
  DocTypeCode,
  GoalEntry,
  InvolvedPlayer,
  InvolvedStaff,
  RefertoData,
  SubstitutionEntry,
  TeamSide,
  UploadedDoc,
} from '../types/referto';

const DIGIT_TO_LETTER: Record<string, string> = {
  '0': 'O',
  '1': 'I',
  '2': 'Z',
  '5': 'S',
  '6': 'G',
  '8': 'B',
};

const LETTER_TO_DIGIT: Record<string, string> = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  Z: '2',
  S: '5',
  G: '6',
  B: '8',
};

function fixItalianDocNumber(raw: string, docType: DocTypeCode): string {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';

  if (docType === '5') {
    return clean
      .split('')
      .map((ch) => LETTER_TO_DIGIT[ch] ?? ch)
      .join('');
  }

  if (docType === '1' && clean.length === 9) {
    const chars = clean.split('');
    chars[0] = DIGIT_TO_LETTER[chars[0]] ?? chars[0];
    chars[1] = DIGIT_TO_LETTER[chars[1]] ?? chars[1];
    for (let i = 2; i <= 6; i++) {
      chars[i] = LETTER_TO_DIGIT[chars[i]] ?? chars[i];
    }

    const prefix = chars[0] + chars[1];
    const lastTwoAreDigits = /\d/.test(chars[7]) && /\d/.test(chars[8]);
    if (!prefix.startsWith('C') && lastTwoAreDigits) {
      return chars.join('');
    }

    chars[7] = DIGIT_TO_LETTER[chars[7]] ?? chars[7];
    chars[8] = DIGIT_TO_LETTER[chars[8]] ?? chars[8];
    return chars.join('');
  }

  return clean;
}

const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 60_000;

export const OPENROUTER_FREE_VISION_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
] as const;

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const SURNAME_PARTICLES = new Set([
  'DE',
  'DI',
  'DA',
  'DAL',
  'DEL',
  'DELLA',
  'DELLI',
  'DELLO',
  'DEI',
  'DEGLI',
  'EL',
  'LA',
  'LE',
  'LI',
  'LO',
  'VAN',
  'VON',
  'MC',
  'SAN',
]);

// --- Prompts (focused single-image prompts, zero fake examples or 0-minute placeholders) ---

function buildMod2Prompt(): string {
  return `Leggi SOLO questa foto del Mod. 2 AIA/FIGC. Rispondi SOLO con JSON valido (zero markdown, zero testo extra).
REGOLE:
- Sinistra = squadra ospitante ("casa"), Destra = squadra ospitata ("fuori").
- Se una sezione ha una barra diagonale "/" ed e vuota, usa [].
- ATTENZIONE COLONNE SOSTITUZIONI: [USCITO] | [ENTRATO] | [AL MINUTO] | [TEMPO (1 o 2)]. NON confondere TEMPO (1 o 2) con AL MINUTO!
- Chiavi JSON richieste:
  - campionato, girone, giornata, dataGara (DD/MM/YYYY), squadraCasa, squadraFuori (stringhe)
  - risultatoCasa, risultatoFuori (interi >= 0)
  - ammoniti: array di {"team":"casa|fuori","shirtNumber":"","name":""}
  - espulsi: array di {"team":"casa|fuori","shirtNumber":"","name":""}
  - dirigenti: array di {"team":"casa|fuori","type":"AMM|ESP","name":""}
  - sostituzioni: array di {"team":"casa|fuori","outShirtNumber":"","inShirtNumber":"","minute":numero,"half":"1|2"}`;
}

function buildDistintaPrompt(sideLabel: string): string {
  return `Trascrivi TUTTE le righe presenti in questa Distinta FIGC-LND (${sideLabel}) in ordine dalla riga 1 all'ultima, senza saltare nessuna riga. Rispondi SOLO con JSON valido (zero markdown).
Ogni elemento di "rows" e un array di 8 stringhe in questo ordine ESATTO (da sinistra a destra nella tabella):
[0] numero maglia
[1] data nascita (DD/MM/YYYY)
[2] COGNOME NOME (senza "(P)" o "(R)")
[3] ruolo: "R" se compare "(R)" o numero riga/maglia >= 12, altrimenti "T"
[4] capitano: "C", "V" oppure ""
[5] N. Matricola F.I.G.C. (colonna prima di C.I./Tess.)
[6] tipo doc: "CI" se C.I., "TESS" se Tess.
[7] numero documento (colonna Numero SUBITO A DESTRA di C.I. o Tess. — MAI copiare la matricola!)
In "staff" metti tutti i dirigenti/allenatori/assistenti/massaggiatori in fondo alla distinta come array [ruolo, COGNOME NOME, dataNascita, "CI"|"TESS", numeroTesseraODoc].
Struttura JSON:
{"teamName":"","campionato":"","girone":"","dataGara":"","oraInizio":"","rows":[],"staff":[]}`;
}

function buildTaccuinoPrompt(risultatoCasa: number, risultatoFuori: number): string {
  return `Leggi SOLO questo Taccuino Arbitrale scritto a mano. Rispondi SOLO con JSON valido (zero markdown).
Nota dal Mod. 2: il risultato finale della gara e Casa ${risultatoCasa} - Fuori ${risultatoFuori}. Verifica di trovare ${risultatoCasa} minuti scritti nei riquadri RETI di LOCALI e ${risultatoFuori} minuti nei riquadri RETI di OSPITI (lascia [] se 0 gol).
STRUTTURA VISIVA (da sinistra a destra):
1. FASCIA ESTREMA SINISTRA (banda gialla + banda rossa + righe bianche):
   - In alto: "RECUPERO 1° TEMPO" -> "recupero1Min" (numero intero se c'e una cifra manoscritta, altrimenti null).
   - Sotto: provvedimenti della squadra LOCALE ("casa"). Una RIGA ORIZZONTALE tracciata a penna separa il 1° Tempo (SOPRA la riga -> half="1") dal 2° Tempo (SOTTO la riga -> half="2").
2. CENTRO-SINISTRA (sotto "LOCALI"):
   - Riquadri "RETI 1° TEMPO" -> "goalsCasa1T" e "RETI 2° TEMPO" -> "goalsCasa2T": lista di stringhe con i minuti scritti dentro quei riquadri (es. ["20", "35R"] se rigore). IGNORA completamente la tabella "SOSTITUZIONI" sotto i riquadri reti!
3. CENTRO-DESTRA (sotto "OSPITI"):
   - Riquadri "RETI 1° TEMPO" -> "goalsFuori1T" e "RETI 2° TEMPO" -> "goalsFuori2T": lista di stringhe con i minuti scritti dentro quei riquadri. IGNORA completamente la tabella "SOSTITUZIONI" sotto i riquadri reti!
4. FASCIA ESTREMA DESTRA (banda gialla + banda rossa + righe bianche):
   - In alto: "RECUPERO 2° TEMPO" -> "recupero2Min" (numero intero se c'e una cifra manoscritta, altrimenti null).
   - Sotto: provvedimenti della squadra OSPITE ("fuori"), con la stessa riga orizzontale tra 1° Tempo (sopra) e 2° Tempo (sotto).
Ogni elemento di "cards" ha: team ("casa"|"fuori"), half ("1"|"2"), shirtNumber (numero maglia in colonna gialla), minute (intero del minuto seguito da ', NON il numero maglia), isExpulsion (true se c'e una X nella colonna rossa), abbr (IMP, SPA, TRAT, PRO, REA, DOGSO, GFG, CV, OFF, 2A, RIT, DIST, SIM, MANO).
Struttura JSON:
{"recupero1Min":null,"recupero2Min":null,"goalsCasa1T":[],"goalsCasa2T":[],"goalsFuori1T":[],"goalsFuori2T":[],"cards":[]}`;
}

// --- HTTP & JSON helpers ---

function parseJsonResponse(rawText: string): any {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Risposta JSON dal modello non valida.');
  }
}

async function callSingleImageVision(
  apiKey: string,
  prompt: string,
  doc: UploadedDoc,
  taskLabel: string
): Promise<{ parsed: any; modelUsed: string }> {
  if (doc.mimeType === 'application/pdf') {
    throw new Error(
      `Il documento "${doc.name}" è ancora in formato PDF e va convertito in immagine prima dell'invio.`
    );
  }

  const content = [
    { type: 'text', text: prompt },
    {
      type: 'image_url',
      image_url: { url: `data:${doc.mimeType};base64,${doc.base64}` },
    },
  ];

  let lastError = 'Errore sconosciuto nella chiamata a OpenRouter.';

  for (const model of OPENROUTER_FREE_VISION_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const bodyPayload: Record<string, any> = {
          model,
          temperature: 0.0,
          max_tokens: 4096,
          messages: [{ role: 'user', content }],
        };
        if (model.includes('nemotron')) {
          bodyPayload.reasoning = { enabled: false };
        }

        const response = await fetch(OPENROUTER_ENDPOINT, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
            'HTTP-Referer': 'https://referto-s4y-open.local',
            'X-Title': 'referto-s4y-open',
          },
          body: JSON.stringify(bodyPayload),
        });

        if (response.status === 401 || response.status === 403) {
          const errText = await response.text();
          throw new Error(
            `Chiave OpenRouter non valida o non autorizzata (HTTP ${response.status}). Verifica la chiave nelle Impostazioni.\n${errText.slice(0, 200)}`
          );
        }

        if (!response.ok) {
          const errText = await response.text();
          lastError = `[${taskLabel}] ${model} HTTP ${response.status}: ${errText.slice(0, 200)}`;
          if (response.status === 429 || !RETRYABLE_STATUSES.has(response.status)) {
            break;
          }
          if (attempt === 1) {
            await sleep(1200);
            continue;
          }
          break;
        }

        const payload = await response.json();
        const rawContent = payload?.choices?.[0]?.message?.content;
        if (typeof rawContent !== 'string' || !rawContent.trim()) {
          lastError = `[${taskLabel}] ${model}: risposta vuota`;
          break;
        }

        const parsed = parseJsonResponse(rawContent);
        return { parsed, modelUsed: model };
      } catch (err: any) {
        if (err?.message?.includes('Chiave OpenRouter non valida')) {
          throw err;
        }
        lastError =
          err?.name === 'AbortError'
            ? `[${taskLabel}] ${model}: timeout dopo ${REQUEST_TIMEOUT_MS / 1000}s`
            : `[${taskLabel}] ${model}: ${err?.message ?? String(err)}`;
        if (attempt === 1 && err?.name !== 'AbortError') {
          await sleep(1000);
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error(
    `Impossibile analizzare "${taskLabel}" con i modelli gratuiti OpenRouter.\n\nDettaglio: ${lastError}`
  );
}

// --- Normalization & matching helpers ---

function normUpper(raw: unknown): string {
  return String(raw ?? '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9 '/.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normAlpha(raw: unknown): string {
  return normUpper(raw)
    .replace(/[^A-Z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTeam(raw: unknown): TeamSide {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('fuor') || s.includes('ospitat') || s === 'away') return 'fuori';
  return 'casa';
}

function normalizeHalf(raw: unknown): '1' | '2' {
  const s = String(raw ?? '').trim();
  return s === '1' || s.startsWith('1') ? '1' : '2';
}

function normalizeDocType(rawType: unknown, rawNum?: unknown): DocTypeCode {
  const numClean = String(rawNum ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (/^\d{6,10}$/.test(numClean)) return '5';
  const s = String(rawType ?? '').toUpperCase().trim();
  if (s === '5' || s.includes('TESS') || s.includes('LND') || s.includes('FIGC')) {
    return '5';
  }
  if (s === '2' || s.includes('PATENT')) return '2';
  if (s === '3' || s.includes('PASSAP')) return '3';
  if (s === '4' || s.includes('FOTO')) return '4';
  if (s === '6' || s.includes('CONOSC')) return '6';
  if (s === '7' || s.includes('ALTRO')) return '7';
  return '1';
}

function normalizeCaptainRole(raw: unknown): CaptainRole {
  const s = String(raw ?? '').toUpperCase().trim();
  if (s === 'C' || s.startsWith('CAP')) return 'C';
  if (s === 'V' || s.includes('VICE')) return 'V';
  return '';
}

function splitFullName(raw: string): { surname: string; name: string } {
  const cleaned = normUpper(raw)
    .replace(/\(\s*[PR]\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return { surname: '', name: '' };

  const tokens = cleaned.split(' ').filter(Boolean);
  if (tokens.length === 1) return { surname: tokens[0], name: '' };
  if (tokens.length === 2) return { surname: tokens[0], name: tokens[1] };

  if (SURNAME_PARTICLES.has(tokens[0])) {
    return {
      surname: tokens.slice(0, 2).join(' '),
      name: tokens.slice(2).join(' '),
    };
  }
  return {
    surname: tokens[0],
    name: tokens.slice(1).join(' '),
  };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function resolveMotivoCode(
  rawCode: unknown,
  abbrRaw: unknown,
  category: DisciplinaryCategory
): string {
  const allowedList =
    category === 'AMMONIZIONE_CALCIATORI'
      ? AMMONIZIONE_CALCIATORI_MOTIVI
      : category === 'ESPULSIONE_CALCIATORI'
      ? ESPULSIONE_CALCIATORI_MOTIVI
      : category === 'AMMONIZIONE_DIRIGENTI'
      ? AMMONIZIONE_DIRIGENTI_MOTIVI
      : ESPULSIONE_DIRIGENTI_MOTIVI;

  const code = String(rawCode ?? '').trim();
  if (allowedList.some((m) => m.value === code)) {
    return code;
  }

  const abbr = String(abbrRaw ?? '').toUpperCase().trim();
  if (category === 'AMMONIZIONE_CALCIATORI') {
    if (abbr.includes('SPA')) return '3';
    if (abbr.includes('TRA')) return '4';
    if (abbr.includes('PRO')) return '18';
    if (abbr.includes('DOGSO')) return '42';
    if (abbr.includes('RIT')) return '20';
    if (abbr.includes('DIST')) return '21';
    if (abbr.includes('SIM')) return '7';
    if (abbr.includes('MANO')) return '38';
    if (abbr.includes('INF')) return '19';
    if (abbr.includes('MAGLIA')) return '16';
    return '2';
  }
  if (category === 'ESPULSIONE_CALCIATORI') {
    if (abbr.includes('2A') || abbr.includes('DA')) return '30';
    if (abbr.includes('DOGSO')) return '50';
    if (abbr.includes('REA') || abbr.includes('CV')) return '51';
    if (abbr.includes('OFF') || abbr.includes('ING') || abbr.includes('PRO')) return '29';
    return '52';
  }
  if (category === 'AMMONIZIONE_DIRIGENTI') {
    if (abbr.includes('RIT')) return '55';
    if (abbr.includes('AREA')) return '54';
    return '57';
  }
  if (abbr.includes('OFF') || abbr.includes('ING')) return '72';
  if (abbr.includes('2A') || abbr.includes('DA')) return '71';
  return '66';
}

function mapStaffRoleCode(roleLabelRaw: string): { code: string; label: string } {
  const s = roleLabelRaw.toLowerCase();
  if (s.includes('second')) return { code: '10', label: 'Allenatore in Seconda' };
  if (s.includes('allen')) return { code: '5', label: 'Allenatore' };
  if (s.includes('massagg')) return { code: '6', label: 'Massaggiatore' };
  if (s.includes('medic')) return { code: '4', label: 'Medico' };
  if (s.includes('assisten')) return { code: '8', label: 'Assistente di Parte' };
  if (s.includes('addett')) return { code: '7', label: "Addetto all'Arbitro (solo Casa)" };
  if (s.includes('portier')) return { code: '12', label: 'Preparatore dei Portieri' };
  if (s.includes('atlet')) return { code: '11', label: 'Preparatore Atletico' };
  return { code: '3', label: 'Dirigente Responsabile' };
}

// --- Distinta parsing ---

interface ParsedDistintaRoster {
  teamName: string;
  campionato: string;
  girone: string;
  dataGara: string;
  oraInizio: string;
  playersByShirt: Map<string, InvolvedPlayer>;
  staff: InvolvedStaff[];
}

function parseCompactDistinta(raw: any, team: TeamSide): ParsedDistintaRoster {
  const playersByShirt = new Map<string, InvolvedPlayer>();
  const rows = Array.isArray(raw?.rows)
    ? raw.rows
    : Array.isArray(raw?.players)
    ? raw.players
    : [];

  rows.forEach((row: any, idx: number) => {
    let shirtRaw = '';
    let birthDate = '';
    let fullNameRaw = '';
    let roleRaw = '';
    let capRaw = '';
    let matricolaRaw = '';
    let docTypeRaw = '';
    let docNumberRaw = '';

    if (Array.isArray(row)) {
      shirtRaw = String(row[0] ?? '');
      birthDate = String(row[1] ?? '');
      fullNameRaw = String(row[2] ?? '');
      roleRaw = String(row[3] ?? '');
      capRaw = String(row[4] ?? '');
      matricolaRaw = String(row[5] ?? '');
      docTypeRaw = String(row[6] ?? '');
      docNumberRaw = String(row[7] ?? '');
    } else if (row && typeof row === 'object') {
      shirtRaw = String(row.shirtNumber ?? '');
      birthDate = String(row.birthDate ?? '');
      fullNameRaw = `${row.surname ?? ''} ${row.name ?? ''}`.trim();
      roleRaw = String(row.roleType ?? '');
      capRaw = String(row.captainRole ?? '');
      matricolaRaw = String(row.matricola ?? '');
      docTypeRaw = String(row.docType ?? '');
      docNumberRaw = String(row.docNumber ?? '');
    }

    const shirtNumber = shirtRaw.replace(/[^0-9]/g, '');
    if (!shirtNumber || !fullNameRaw.trim()) return;
    if (playersByShirt.has(shirtNumber)) return;

    const hasRTag = /\(\s*R\s*\)/i.test(fullNameRaw);
    const { surname, name } = splitFullName(fullNameRaw);
    if (!surname && !name) return;

    const captainRole: CaptainRole =
      normalizeCaptainRole(capRaw) || normalizeCaptainRole(roleRaw);
    const numVal = Number(shirtNumber);
    const roleType: 'titolare' | 'riserva' =
      hasRTag || roleRaw.toUpperCase().trim() === 'R' || numVal >= 12
        ? 'riserva'
        : 'titolare';

    const docType = normalizeDocType(docTypeRaw, docNumberRaw);
    const fixedDoc = fixItalianDocNumber(docNumberRaw, docType);
    const docNumber = fixedDoc || normUpper(docNumberRaw).replace(/[^A-Z0-9]/g, '');
    const cleanMatr = matricolaRaw.replace(/[^0-9]/g, '');
    const copiedMatricola = Boolean(
      docNumber && cleanMatr && docNumber === cleanMatr && docType === '1'
    );

    playersByShirt.set(shirtNumber, {
      id: `ply_${team}_${shirtNumber}_${idx}`,
      team,
      roleType,
      shirtNumber,
      surname,
      name,
      birthDate: birthDate.trim(),
      captainRole,
      docType,
      docNumber: copiedMatricola ? '' : docNumber,
      needsReview: !docNumber || copiedMatricola,
      reviewNote: !docNumber
        ? 'Documento mancante sulla distinta'
        : copiedMatricola
        ? 'Possibile matricola copiata: verifica docNumber'
        : '',
    });
  });

  const staff: InvolvedStaff[] = [];
  const rawStaff = Array.isArray(raw?.staff) ? raw.staff : [];
  rawStaff.forEach((s: any, idx: number) => {
    let roleLabelRaw = '';
    let fullNameRaw = '';
    let birthDate = '';
    let docTypeRaw = '';
    let docNumberRaw = '';

    if (Array.isArray(s)) {
      roleLabelRaw = String(s[0] ?? '');
      fullNameRaw = String(s[1] ?? '');
      birthDate = String(s[2] ?? '');
      docTypeRaw = String(s[3] ?? '');
      docNumberRaw = String(s[4] ?? '');
    } else if (s && typeof s === 'object') {
      roleLabelRaw = String(s.roleLabel ?? '');
      fullNameRaw = `${s.surname ?? ''} ${s.name ?? ''}`.trim();
      birthDate = String(s.birthDate ?? '');
      docTypeRaw = String(s.docType ?? '');
      docNumberRaw = String(s.docNumber ?? '');
    }

    const cleanedName = fullNameRaw
      .replace(/^[A-ZÀ-Ü\s'.-]{3,}:/i, '')
      .replace(/\(\s*\d{2}\/\d{2}\/\d{4}\s*\)/g, '')
      .trim();
    const { surname, name } = splitFullName(cleanedName);
    if (!surname) return;

    const mappedRole = mapStaffRoleCode(roleLabelRaw);
    const docType = normalizeDocType(docTypeRaw || '5', docNumberRaw);
    const docNumber =
      fixItalianDocNumber(docNumberRaw, docType) ||
      normUpper(docNumberRaw).replace(/[^A-Z0-9]/g, '');

    staff.push({
      id: `stf_${team}_${idx}`,
      team,
      roleCode: mappedRole.code,
      roleLabel: mappedRole.label,
      surname,
      name,
      birthDate: birthDate.trim(),
      docType,
      docNumber,
      needsReview: !docNumber,
      reviewNote: !docNumber ? 'Documento/tessera dirigente da verificare' : '',
    });
  });

  return {
    teamName: String(raw?.teamName ?? '').trim(),
    campionato: String(raw?.campionato ?? '').trim(),
    girone: String(raw?.girone ?? '').trim(),
    dataGara: String(raw?.dataGara ?? '').trim(),
    oraInizio: String(raw?.oraInizio ?? '').trim(),
    playersByShirt,
    staff,
  };
}

// --- Metadata helpers ---

function cleanClubName(raw: string): string {
  return raw
    .replace(/^\d{5,7}\s+/, '')
    .replace(/\(\s*[AR]\s*\)\s*$/i, '')
    .trim();
}

function resolveTeamNames(
  distCasaName: string,
  distFuoriName: string,
  mod2Casa: string,
  mod2Fuori: string
): { casa: string; fuori: string } {
  const dcClean = cleanClubName(distCasaName);
  const dfClean = cleanClubName(distFuoriName);

  const casaHasBoth = dcClean.includes(' - ');
  const fuoriHasBoth = dfClean.includes(' - ');

  let casa = !casaHasBoth && dcClean ? dcClean : '';
  let fuori = !fuoriHasBoth && dfClean ? dfClean : '';

  const splitPair = dcClean.includes(' - ')
    ? dcClean
    : dfClean.includes(' - ')
    ? dfClean
    : '';
  if (splitPair) {
    const parts = splitPair.split(' - ').map((p) => cleanClubName(p));
    if (parts.length >= 2) {
      if (!casa) casa = parts[0];
      if (!fuori) fuori = parts[1];
    }
  }

  return {
    casa: casa || mod2Casa.trim(),
    fuori: fuori || mod2Fuori.trim(),
  };
}

function normalizeDateString(raw: string): string {
  const m = raw.trim().match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (!m) return raw.trim();
  return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
}

function resolveMatchMeta(
  mod2: any,
  distCasa: ParsedDistintaRoster,
  distFuori: ParsedDistintaRoster
) {
  const m2Camp = String(mod2?.campionato ?? '').trim();
  const m2Gir = String(mod2?.girone ?? '').trim();
  const m2Gior = String(mod2?.giornata ?? '').trim();

  // Prefer official Distinta header unless Distinta misread "CALCIO A 5" while Mod. 2 is clearer
  const rawCamp =
    distFuori.campionato ||
    (distCasa.campionato && !distCasa.campionato.includes('CALCIO A 5')
      ? distCasa.campionato
      : '') ||
    m2Camp;
  const campionato = rawCamp
    .replace(/\s+GIRONE\s+[A-Z0-9]+\s*$/i, '')
    .trim();

  const girMatch =
    (distCasa.girone || distFuori.girone || m2Gir).match(/\b([A-Z])\b/i) ??
    m2Camp.match(/GIR\.?\s*([A-Z0-9]+)/i);
  const girone = girMatch ? girMatch[1].toUpperCase() : m2Gir.trim();

  const giorMatch = `${m2Gior} ${m2Gir} ${m2Camp}`.match(
    /(?:GIOR(?:NATA)?\.?\s*|^)(\d{1,2})\b/i
  );
  const giornata =
    m2Gior.replace(/[^0-9]/g, '') || (giorMatch ? giorMatch[1] : '');

  const oraRaw = distFuori.oraInizio || distCasa.oraInizio || '14:30';
  const oraMatch = oraRaw.match(/(\d{1,2}:\d{2})/);
  const oraInizio = oraMatch ? oraMatch[1] : '14:30';

  const dataGara = normalizeDateString(
    String(mod2?.dataGara ?? '').trim() ||
      distCasa.dataGara ||
      distFuori.dataGara
  );

  const clubs = resolveTeamNames(
    distCasa.teamName,
    distFuori.teamName,
    String(mod2?.squadraCasa ?? ''),
    String(mod2?.squadraFuori ?? '')
  );

  return {
    campionato,
    girone,
    giornata,
    dataGara,
    oraInizio,
    squadraCasa: clubs.casa,
    squadraFuori: clubs.fuori,
    risultatoCasa: Math.max(0, Number(mod2?.risultatoCasa ?? 0) || 0),
    risultatoFuori: Math.max(0, Number(mod2?.risultatoFuori ?? 0) || 0),
    tempiRegolamentariMin: 45,
  };
}

// --- Goal & Taccuino parsing ---

function parseGoalTokens(
  tokens: unknown,
  team: TeamSide,
  half: '1' | '2',
  out: GoalEntry[],
  uidPrefix: string
) {
  if (!Array.isArray(tokens)) return;
  tokens.forEach((raw, idx) => {
    const s = String(raw ?? '').trim();
    const minMatch = s.match(/\d{1,2}/);
    if (!minMatch) return;
    const minute = Number(minMatch[0]);
    if (!Number.isFinite(minute) || minute <= 0 || minute > 70) return;
    out.push({
      id: `${uidPrefix}_${team}_${half}_${idx}_${Date.now()}`,
      team,
      half,
      minute,
      isPenalty: /R/i.test(s),
    });
  });
}

interface RawTaccuinoCard {
  team: TeamSide;
  half: '1' | '2';
  shirtNumber: string;
  minute: number;
  isExpulsion: boolean;
  abbr: string;
  used: boolean;
}

function matchTaccuinoCard(
  cards: RawTaccuinoCard[],
  team: TeamSide,
  shirtNumber: string,
  isExpulsion: boolean
): RawTaccuinoCard | undefined {
  const pool = cards.filter((c) => !c.used && c.team === team);
  if (pool.length === 0) return undefined;

  const exact = pool.find(
    (c) => c.shirtNumber === shirtNumber && c.isExpulsion === isExpulsion
  );
  if (exact) {
    exact.used = true;
    return exact;
  }

  const sameShirt = pool.find((c) => c.shirtNumber === shirtNumber);
  if (sameShirt) {
    sameShirt.used = true;
    return sameShirt;
  }

  const nearShirt = pool.find(
    (c) => c.shirtNumber && levenshtein(c.shirtNumber, shirtNumber) === 1
  );
  if (nearShirt) {
    nearShirt.used = true;
    return nearShirt;
  }

  if (pool.length === 1) {
    pool[0].used = true;
    return pool[0];
  }
  return undefined;
}

function matchStaffMember(
  rosterStaff: InvolvedStaff[],
  rawName: string
): InvolvedStaff | undefined {
  const targetTokens = normAlpha(rawName).split(' ').filter(Boolean);
  if (targetTokens.length === 0) return undefined;

  let best: InvolvedStaff | undefined;
  let bestScore = Infinity;

  for (const candidate of rosterStaff) {
    const candTokens = `${candidate.surname} ${candidate.name}`
      .split(' ')
      .filter(Boolean);
    for (const t of targetTokens) {
      for (const ct of candTokens) {
        if (t === ct) return candidate;
        const dist = levenshtein(t, ct);
        if (dist <= 2 && dist < bestScore) {
          bestScore = dist;
          best = candidate;
        }
      }
    }
  }
  return best;
}

// --- Public orchestrator ---

export async function extractRefertoWithOpenRouter(
  apiKey: string,
  docs: Record<DocSlotKey, UploadedDoc | null>,
  defaults: AppDefaults,
  onProgress?: (status: string, percent: number) => void
): Promise<RefertoData & { modelUsed?: string }> {
  if (!apiKey.trim()) {
    throw new Error(
      'Inserisci la tua chiave gratuita OpenRouter nelle Impostazioni prima di procedere.'
    );
  }
  if (!docs.mod2 || !docs.distintaCasa || !docs.distintaFuori || !docs.taccuino) {
    throw new Error(
      'Carica tutti e 4 i file (Mod. 2, Distinta Casa, Distinta Fuori, Taccuino).'
    );
  }

  onProgress?.('Analisi Mod. 2 e Distinte (OpenRouter :free)...', 25);

  const mod2Promise = callSingleImageVision(
    apiKey,
    buildMod2Prompt(),
    docs.mod2,
    'Mod. 2'
  );
  const distCasaPromise = callSingleImageVision(
    apiKey,
    buildDistintaPrompt('Casa'),
    docs.distintaCasa,
    'Distinta Casa'
  );
  const distFuoriPromise = callSingleImageVision(
    apiKey,
    buildDistintaPrompt('Fuori'),
    docs.distintaFuori,
    'Distinta Fuori'
  );

  // Chain Taccuino immediately when Mod. 2 completes so Distinte continue in parallel
  const taccuinoPromise = mod2Promise.then((m2Res) => {
    const rCasa = Math.max(0, Number(m2Res.parsed?.risultatoCasa ?? 0) || 0);
    const rFuori = Math.max(0, Number(m2Res.parsed?.risultatoFuori ?? 0) || 0);
    onProgress?.('Analisi Taccuino Arbitrale (OpenRouter :free)...', 60);
    return callSingleImageVision(
      apiKey,
      buildTaccuinoPrompt(rCasa, rFuori),
      docs.taccuino!,
      'Taccuino'
    );
  });

  const [m2Res, dcRes, dfRes, tqRes] = await Promise.all([
    mod2Promise,
    distCasaPromise,
    distFuoriPromise,
    taccuinoPromise,
  ]);

  onProgress?.('Incrocio deterministico dei 4 documenti...', 90);

  const m2 = m2Res.parsed ?? {};
  const tq = tqRes.parsed ?? {};
  const distCasa = parseCompactDistinta(dcRes.parsed, 'casa');
  const distFuori = parseCompactDistinta(dfRes.parsed, 'fuori');

  const match = resolveMatchMeta(m2, distCasa, distFuori);

  // Build substitutions from Mod. 2 enriched with Distinta canonical names
  const rawSubs = Array.isArray(m2.sostituzioni) ? m2.sostituzioni : [];
  const substitutions: SubstitutionEntry[] = rawSubs.map((s: any, idx: number) => {
    const team = normalizeTeam(s.team);
    const map = team === 'casa' ? distCasa.playersByShirt : distFuori.playersByShirt;
    const outShirt = String(s.outShirtNumber ?? '').replace(/[^0-9]/g, '');
    const inShirt = String(s.inShirtNumber ?? '').replace(/[^0-9]/g, '');
    const outP = map.get(outShirt);
    const inP = map.get(inShirt);
    return {
      id: `sub_${idx}_${Date.now()}`,
      team,
      half: normalizeHalf(s.half),
      minute: Math.max(1, Number(s.minute) || 1),
      outShirtNumber: outShirt,
      outName: outP ? `${outP.surname} ${outP.name}`.trim() : '',
      inShirtNumber: inShirt,
      inName: inP ? `${inP.surname} ${inP.name}`.trim() : '',
    };
  });

  // Track which substitute players entered in 2° Tempo
  const enteredSecondHalf = new Set<string>();
  substitutions.forEach((sub) => {
    if (sub.half === '2' && sub.inShirtNumber) {
      enteredSecondHalf.add(`${sub.team}:${sub.inShirtNumber}`);
    }
  });

  // Parse raw Taccuino cards pool
  const taccuinoCards: RawTaccuinoCard[] = (Array.isArray(tq.cards) ? tq.cards : []).map(
    (c: any) => ({
      team: normalizeTeam(c.team),
      half: normalizeHalf(c.half),
      shirtNumber: String(c.shirtNumber ?? '').replace(/[^0-9]/g, ''),
      minute: Math.max(1, Number(c.minute) || 1),
      isExpulsion: Boolean(c.isExpulsion),
      abbr: normUpper(c.abbr ?? ''),
      used: false,
    })
  );

  // Build involved players set strictly from Mod. 2 actions
  const involvedShirts = { casa: new Set<string>(), fuori: new Set<string>() };
  const addShirt = (team: TeamSide, shirt: string) => {
    const clean = shirt.replace(/[^0-9]/g, '');
    if (clean) involvedShirts[team].add(clean);
  };

  const ammoniti = Array.isArray(m2.ammoniti) ? m2.ammoniti : [];
  const espulsi = Array.isArray(m2.espulsi) ? m2.espulsi : [];
  const m2Dirigenti = Array.isArray(m2.dirigenti) ? m2.dirigenti : [];

  ammoniti.forEach((a: any) => addShirt(normalizeTeam(a.team), String(a.shirtNumber ?? '')));
  espulsi.forEach((e: any) => addShirt(normalizeTeam(e.team), String(e.shirtNumber ?? '')));
  substitutions.forEach((sub) => {
    addShirt(sub.team, sub.outShirtNumber);
    addShirt(sub.team, sub.inShirtNumber);
  });

  const collectPlayers = (team: TeamSide): InvolvedPlayer[] => {
    const map = team === 'casa' ? distCasa.playersByShirt : distFuori.playersByShirt;
    const list: InvolvedPlayer[] = [];
    for (const shirt of involvedShirts[team]) {
      const found = map.get(shirt);
      if (found) {
        list.push(found);
      } else {
        const fromMod2 = [...ammoniti, ...espulsi].find(
          (x: any) =>
            normalizeTeam(x.team) === team &&
            String(x.shirtNumber ?? '').replace(/[^0-9]/g, '') === shirt
        );
        const { surname, name } = splitFullName(String(fromMod2?.name ?? ''));
        list.push({
          id: `ply_missing_${team}_${shirt}_${Date.now()}`,
          team,
          roleType: Number(shirt) >= 12 ? 'riserva' : 'titolare',
          shirtNumber: shirt,
          surname,
          name,
          birthDate: '',
          captainRole: '',
          docType: '1',
          docNumber: '',
          needsReview: true,
          reviewNote: 'Giocatore non trovato sulla distinta: verifica dati e documento',
        });
      }
    }
    return list;
  };

  const allPlayers = [...collectPlayers('casa'), ...collectPlayers('fuori')];
  const groupRank = (p: InvolvedPlayer) =>
    p.team === 'casa'
      ? p.roleType === 'titolare'
        ? 0
        : 1
      : p.roleType === 'titolare'
      ? 2
      : 3;
  allPlayers.sort(
    (a, b) =>
      groupRank(a) - groupRank(b) ||
      (Number(a.shirtNumber) || 99) - (Number(b.shirtNumber) || 99)
  );

  // Build disciplinary entries driven strictly by Mod. 2 + Taccuino enrichment
  const disciplinary: DisciplinaryEntry[] = [];
  let discIdx = 0;

  const pushPlayerCard = (item: any, isExpulsion: boolean) => {
    const team = normalizeTeam(item.team);
    const shirtNumber = String(item.shirtNumber ?? '').replace(/[^0-9]/g, '');
    const map = team === 'casa' ? distCasa.playersByShirt : distFuori.playersByShirt;
    const player = map.get(shirtNumber);
    const personFullName = player
      ? `${player.surname} ${player.name}`.trim()
      : normUpper(item.name ?? '');

    const card = matchTaccuinoCard(taccuinoCards, team, shirtNumber, isExpulsion);
    let half: '1' | '2' = card?.half ?? '1';
    if (enteredSecondHalf.has(`${team}:${shirtNumber}`)) {
      half = '2';
    }
    const minute = card?.minute ?? 1;
    const abbr = card?.abbr ?? '';
    const category: DisciplinaryCategory = isExpulsion
      ? 'ESPULSIONE_CALCIATORI'
      : 'AMMONIZIONE_CALCIATORI';

    disciplinary.push({
      id: `disc_${discIdx++}_${Date.now()}`,
      category,
      team,
      half,
      minute,
      shirtNumber,
      personFullName,
      taccuinoAbbr: abbr,
      motivoCode: resolveMotivoCode('', abbr, category),
      description: '',
      needsDescription: isExpulsion,
      lowConfidence: !card,
    });
  };

  ammoniti.forEach((a: any) => pushPlayerCard(a, false));
  espulsi.forEach((e: any) => pushPlayerCard(e, true));

  // Build involved staff + staff disciplinary strictly from Mod. 2 dirigenti
  const involvedStaff: InvolvedStaff[] = [];
  m2Dirigenti.forEach((d: any, idx: number) => {
    const team = normalizeTeam(d.team);
    const rawName = normUpper(d.name ?? '');
    if (!rawName) return;

    const rosterStaff = team === 'casa' ? distCasa.staff : distFuori.staff;
    const matched = matchStaffMember(rosterStaff, rawName);
    if (matched) {
      if (!involvedStaff.some((s) => s.id === matched.id)) {
        involvedStaff.push(matched);
      }
    } else {
      const { surname, name } = splitFullName(rawName);
      involvedStaff.push({
        id: `stf_missing_${team}_${idx}_${Date.now()}`,
        team,
        roleCode: '3',
        roleLabel: 'Dirigente Responsabile',
        surname,
        name,
        birthDate: '',
        docType: '5',
        docNumber: '',
        needsReview: true,
        reviewNote: 'Dirigente sanzionato non abbinato automaticamente sulla distinta',
      });
    }

    const isExpulsion = String(d.type ?? '').toUpperCase().includes('ESP');
    const category: DisciplinaryCategory = isExpulsion
      ? 'ESPULSIONE_DIRIGENTI'
      : 'AMMONIZIONE_DIRIGENTI';
    const personFullName = matched
      ? `${matched.surname} ${matched.name}`.trim()
      : rawName;

    disciplinary.push({
      id: `disc_${discIdx++}_${Date.now()}`,
      category,
      team,
      half: '2',
      minute: 1,
      shirtNumber: '',
      personFullName,
      taccuinoAbbr: 'PRO',
      motivoCode: resolveMotivoCode('', 'PRO', category),
      description: '',
      needsDescription: isExpulsion,
      lowConfidence: true,
    });
  });

  // Goals from Taccuino
  const goals: GoalEntry[] = [];
  parseGoalTokens(tq.goalsCasa1T, 'casa', '1', goals, 'gol');
  parseGoalTokens(tq.goalsCasa2T, 'casa', '2', goals, 'gol');
  parseGoalTokens(tq.goalsFuori1T, 'fuori', '1', goals, 'gol');
  parseGoalTokens(tq.goalsFuori2T, 'fuori', '2', goals, 'gol');
  goals.sort((a, b) => Number(a.half) - Number(b.half) || a.minute - b.minute);

  // Duration
  const rawRec1 = Number(tq.recupero1Min ?? 0);
  const rawRec2 = Number(tq.recupero2Min ?? 0);
  const recupero1Min = Number.isFinite(rawRec1) && rawRec1 >= 0 && rawRec1 <= 15 ? rawRec1 : 0;
  const recupero2Min = Number.isFinite(rawRec2) && rawRec2 >= 0 && rawRec2 <= 20 ? rawRec2 : 0;

  // Warnings
  const warnings: string[] = [];
  if (disciplinary.some((d) => d.needsDescription)) {
    warnings.push(
      'Rilevata almeno una espulsione: scrivi la descrizione dei fatti prima di compilare Sinfonia4You.'
    );
  }
  if (disciplinary.some((d) => d.lowConfidence)) {
    warnings.push(
      'Alcuni minuti o motivi sul Taccuino non sono stati abbinati con certezza: verifica la sezione Disciplina.'
    );
  }
  if (allPlayers.some((p) => p.needsReview)) {
    warnings.push(
      'Controlla i giocatori contrassegnati con avviso nella sezione Liste Gara (documento mancante o da verificare).'
    );
  }

  const casaGoals = goals.filter((g) => g.team === 'casa').length;
  const fuoriGoals = goals.filter((g) => g.team === 'fuori').length;
  if (casaGoals !== match.risultatoCasa || fuoriGoals !== match.risultatoFuori) {
    warnings.push(
      `Il numero di reti estratte (${casaGoals}-${fuoriGoals}) non coincide con il risultato (${match.risultatoCasa}-${match.risultatoFuori}): controlla la sezione Reti.`
    );
  }

  return {
    match,
    defaults: { ...defaults },
    duration: {
      tempo1Min: match.tempiRegolamentariMin,
      recupero1Min,
      intervalloMin: defaults.intervalloMinuti,
      tempo2Min: match.tempiRegolamentariMin,
      recupero2Min,
    },
    players: allPlayers,
    staff: involvedStaff,
    goals,
    disciplinary,
    substitutions,
    notePubblico: '',
    noteVarie: '',
    warnings,
    modelUsed: m2Res.modelUsed,
  };
}
