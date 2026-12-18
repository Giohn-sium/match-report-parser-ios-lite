export const SINFONIA_URLS = {
  gestioneReferti:
    'https://servizi.aia-figc.it/sinfonia4you/area_utenti/area_tecnica/gestione_referti/default.asp',
  nuovoInserimento:
    'https://servizi.aia-figc.it/sinfonia4you/area_utenti/area_tecnica/gestione_referti/nuovo_inserimento/default.asp',
} as const;

export const DOC_TYPE_OPTIONS = [
  { value: '1', label: "Carta d'Identità" },
  { value: '5', label: 'Tessera Federale / Lega / SGS' },
  { value: '2', label: 'Patente' },
  { value: '3', label: 'Passaporto' },
  { value: '4', label: 'Fotografia Autenticata' },
  { value: '6', label: 'Conoscenza Personale' },
  { value: '7', label: 'Altro Documento' },
] as const;

export const DIRIGENTI_ROLES = [
  { value: '3', label: 'Dirigente Responsabile' },
  { value: '8', label: 'Assistente di Parte' },
  { value: '5', label: 'Allenatore' },
  { value: '6', label: 'Massaggiatore' },
  { value: '4', label: 'Medico' },
  { value: '7', label: "Addetto all'Arbitro (solo Casa)" },
  { value: '10', label: 'Allenatore in Seconda' },
  { value: '11', label: 'Preparatore Atletico' },
  { value: '12', label: 'Preparatore dei Portieri' },
  { value: '9', label: 'Dirigente (Altro)' },
] as const;

export const SVOLGIMENTO_OPTIONS = [
  { value: '1', label: 'Disputata Regolarmente' },
  { value: '2', label: 'Disputata Con Sospensioni' },
  { value: '3', label: 'Sospesa' },
  { value: '4', label: 'Sospesa per Incidenti' },
  { value: '5', label: 'Pro Forma' },
  { value: '6', label: 'Non Disputata' },
] as const;

export const ORDINE_OPTIONS = [
  { value: '1', label: 'Adeguate con Forza Pubblica' },
  { value: '2', label: 'Adeguate senza Forza Pubblica' },
  { value: '3', label: 'Inadeguate con Forza Pubblica' },
  { value: '4', label: 'Inadeguate senza Forza Pubblica' },
] as const;

export const AMBULANZA_OPTIONS = [
  { value: '1', label: 'Presente' },
  { value: '2', label: 'NON Presente' },
] as const;

export interface MotivoOption {
  value: string;
  label: string;
}

export const AMMONIZIONE_CALCIATORI_MOTIVI: MotivoOption[] = [
  { value: '2', label: 'COMPORTAMENTO ANTISPORTIVO - Commette in modo imprudente un Fallo' },
  { value: '3', label: 'COMPORTAMENTO ANTISPORTIVO - Commette un Fallo per interrompere una promettente' },
  { value: '4', label: 'COMPORTAMENTO ANTISPORTIVO - Trattiene un avversario per allontanarlo dal Pallo' },
  { value: '18', label: 'PROTESTE - Protesta con parole o gesti nei confronti degli Ufficiali di Gara' },
  { value: '42', label: "DOGSO - Commette un'infrazione nella propria area di rigore nel tentativo di gi" },
  { value: '20', label: 'RIPRESA DEL GIOCO - Ritarda la ripresa del Gioco' },
  { value: '21', label: "DISTANZA REGOLAMENTARE - Non rispetta la distanza prescritta durante l'esecuzio" },
  { value: '7', label: "COMPORTAMENTO ANTISPORTIVO - Tenta di ingannare l'Arbitro fingendo un infortuni" },
  { value: '38', label: 'COMPORTAMENTO ANTISPORTIVO - Tocca intenzionalmente il pallone con le mani per' },
  { value: '39', label: 'COMPORTAMENTO ANTISPORTIVO - Tocca intenzionalmente il pallone con la mano nel' },
  { value: '19', label: 'INFRAZIONI RIPETUTE - Infrange ripetutamente le Regole del Gioco' },
  { value: '16', label: 'SEGNATURA DI UNA RETE - Si toglie la maglia o si copre la testa con la maglia' },
  { value: '14', label: 'SEGNATURA DI UNA RETE - Compie gesti che sono provocatori o derisori' },
  { value: '17', label: 'SEGNATURA DI UNA RETE - Si copre la propria testa o il proprio volto con una ma' },
  { value: '41', label: 'SEGNATURA DI UNA RETE - Si avvicina agli spettatori in un modo che caus' },
  { value: '46', label: 'COMPORTAMENTO ANTISPORTIVO - Entra, rientra o esce intenzionalmente dal Terreno' },
  { value: '40', label: 'COMPORTAMENTO ANTISPORTIVO - Mostra una mancanza di rispetto nei riguardi dello' },
  { value: '35', label: 'COMPORTAMENTO ANTISPORTIVO - Si rifiuta di uscire dal Terreno di Gioco dopo ave' },
  { value: '34', label: 'EQUIPAGGIAMENTO - Si rifiuta di attenersi alle disposizioni o indossa di nuovo' },
  { value: '43', label: 'LANCIO DI OGGETTI - Lancia un oggetto o il Pallone con imprudenza' },
  { value: '36', label: "CALCIO DI RIGORE - Commette un'infrazione durante l'esecuzione di un Calcio di" },
  { value: '10', label: "COMPORTAMENTO ANTISPORTIVO - Gioca il pallone dopo aver ricevuto l'autorizzazio" },
  { value: '8', label: 'COMPORTAMENTO ANTISPORTIVO - Scambia il Ruolo con il Portiere con il gioco in s' },
  { value: '12', label: 'COMPORTAMENTO ANTISPORTIVO - Traccia dei segni non autorizzati sul Terreno di G' },
  { value: '13', label: 'COMPORTAMENTO ANTISPORTIVO - Usa deliberatamente un espediente per passare il P' },
  { value: '44', label: 'COMPORTAMENTO ANTISPORTIVO - Si appoggia sulle spalle di un compagno per saltar' },
  { value: '45', label: 'COMPORTAMENTO ANTISPORTIVO - Trattiene prolungatamente il Pallone tra gli arti' },
  { value: '33', label: "VAR - Entra nell'area di revisione dell'Arbitro" },
  { value: '37', label: 'VAR - Ripete insistentemente il gesto della Revisione' },
];

export const ESPULSIONE_CALCIATORI_MOTIVI: MotivoOption[] = [
  { value: '30', label: 'DOPPIA AMMONIZIONE - Riceve una seconda Ammonizione nella medesima Gara' },
  { value: '52', label: 'GRAVE FALLO DI GIOCO - Contrasta un avversario con uso di forza eccessiva mette' },
  { value: '50', label: "DOGSO - Impedisce un'evidente opportunità di segnare una Rete ad un avversario" },
  { value: '49', label: "DOGSO - Impedisce un'evidente opportunità di segnare una Rete avversaria toccan" },
  { value: '51', label: 'CONDOTTA VIOLENTA - Compie falli, atti o gesti che arrechino o tendano ad arrec' },
  { value: '47', label: 'CONDOTTA VIOLENTA - Morde o sputa a qualcuno' },
  { value: '29', label: 'OFFESE - Usa un linguaggio o fa dei gesti offensivi, ingiuriosi o minacciosi' },
  { value: '48', label: 'VAR - Entra nella Sala Operativa Video' },
];

export const AMMONIZIONE_DIRIGENTI_MOTIVI: MotivoOption[] = [
  { value: '57', label: 'DIRIGENTI - Dissente con parole o gesti (lancio oggetti / gesti irrispettosi)' },
  { value: '54', label: 'DIRIGENTI - Non rispetta chiaramente / ripetutamente i confini della propria ar' },
  { value: '55', label: 'DIRIGENTI - Ritarda la ripresa di gioco della propria squadra' },
  { value: '56', label: 'DIRIGENTI - Entra intenzionalmente nell’area tecnica avversaria (in modo non ag' },
  { value: '59', label: 'DIRIGENTI - Gesticola eccessivamente / ripetutamente per richiedere un provvedi' },
  { value: '61', label: 'DIRIGENTI - Gesticola o agisce in modo provocatorio' },
  { value: '62', label: 'DIRIGENTI - Tiene un continuo comportamente inaccettabile (comprese ripetute in' },
  { value: '63', label: 'DIRIGENTI - Mostra mancanza di rispetto per il gioco' },
  { value: '64', label: "DIRIGENTI - Commette un'infrazione passibile di ammonizione (v. descrizione)" },
  { value: '58', label: "DIRIGENTI - Entra nell'area di revisione" },
  { value: '60', label: 'DIRIGENTI - Mostra inisistentemente il gesto di revisione VAR' },
];

export const ESPULSIONE_DIRIGENTI_MOTIVI: MotivoOption[] = [
  { value: '66', label: "DIRIGENTI - Esce intenzionalmente dall'area tecnica per dissentire o comportars" },
  { value: '68', label: 'DIRIGENTI - Entra sul terreno di gioco per protestare o interferire con il gioc' },
  { value: '72', label: 'DIRIGENTI - Usa un linguaggio o gesti offensivi, ingiuriosi o minacciosi' },
  { value: '71', label: 'DIRIGENTI - Riceve una seconda ammonizione nella stessa gara' },
  { value: '65', label: 'DIRIGENTI - Ritarda la ripresa di gioco della squadra avversaria' },
  { value: '67', label: 'DIRIGENTI - Entra intenzionalmente nell’area tecnica avversaria in modo aggress' },
  { value: '70', label: 'DIRIGENTI - Tiene un comportamento aggressivo nei confronti di una persona' },
  { value: '74', label: 'DIRIGENTI - Causa un episodio di condotta violenta' },
  { value: '75', label: "DIRIGENTI - Commette un'infrazione passibile di espulsione (v. descrizione)" },
  { value: '73', label: 'DIRIGENTI - Si comporta in modo non appropriato utilizzando strumenti di comuni' },
  { value: '69', label: 'DIRIGENTI - Entra nella sala operativa video' },
];

export const MOTIVI_BY_CATEGORY = {
  AMMONIZIONE_CALCIATORI: AMMONIZIONE_CALCIATORI_MOTIVI,
  ESPULSIONE_CALCIATORI: ESPULSIONE_CALCIATORI_MOTIVI,
  AMMONIZIONE_DIRIGENTI: AMMONIZIONE_DIRIGENTI_MOTIVI,
  ESPULSIONE_DIRIGENTI: ESPULSIONE_DIRIGENTI_MOTIVI,
} as const;
