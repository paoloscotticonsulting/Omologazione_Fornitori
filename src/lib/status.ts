export const STATUSES = [
  'da_invitare', 'invitato', 'in_compilazione', 'inviato', 'in_revisione', 'integrazione', 'approvato', 'approvato_deroga', 'respinto',
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, { it: string; en: string }> = {
  da_invitare: { it: 'Da invitare', en: 'To be invited' },
  invitato: { it: 'Invitato', en: 'Invited' },
  in_compilazione: { it: 'In compilazione', en: 'In progress' },
  inviato: { it: 'Inviato', en: 'Submitted' },
  in_revisione: { it: 'In revisione', en: 'Under review' },
  integrazione: { it: 'Richiesta integrazione', en: 'Additional information requested' },
  approvato: { it: 'Approvato', en: 'Approved' },
  approvato_deroga: { it: 'Approvato con deroga', en: 'Approved with derogation' },
  respinto: { it: 'Non approvato', en: 'Not approved' },
};

/** Il fornitore può modificare le risposte solo in questi stati */
export const EDITABLE: Status[] = ['invitato', 'in_compilazione', 'integrazione'];

/** Stati finali: calcolati in automatico quando tutte le sezioni sono valutate */
export const FINAL: Status[] = ['approvato', 'approvato_deroga', 'respinto'];

export type Action = 'take' | 'reopen';

export const ACTIONS: Record<Action, { label: { it: string; en: string }; from: Status[]; to: Status; adminOnly: boolean; needsNote: boolean }> = {
  take: { label: { it: 'Prendi in carico', en: 'Take charge' }, from: ['inviato'], to: 'in_revisione', adminOnly: false, needsNote: false },
  reopen: { label: { it: 'Richiedi integrazione', en: 'Request additional information' }, from: ['inviato', 'in_revisione', 'approvato', 'approvato_deroga', 'respinto'], to: 'integrazione', adminOnly: false, needsNote: true },
};

// ------------------------------------------------------------------ valutazione delle sezioni

export const OUTCOMES = ['approvato', 'deroga', 'non_approvato'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const OUTCOME_LABEL: Record<Outcome, { it: string; en: string }> = {
  approvato: { it: 'Approvato', en: 'Approved' },
  deroga: { it: 'Approvato con deroga', en: 'Approved with derogation' },
  non_approvato: { it: 'Non approvato', en: 'Not approved' },
};

/** Classe colore: in corso azzurro, approvata verde, deroga gialla, non approvata rossa */
export const outcomeClass = (o: string | null | undefined) =>
  o === 'approvato' ? 'sv-ok' : o === 'deroga' ? 'sv-deroga' : o === 'non_approvato' ? 'sv-no' : 'sv-corso';

export const outcomeLabel = (o: string | null | undefined, lang: 'it' | 'en' = 'it') =>
  o && o in OUTCOME_LABEL ? OUTCOME_LABEL[o as Outcome][lang] : lang === 'en' ? 'In progress' : 'In corso';

/** Esito complessivo: almeno una non approvata → Non approvato; almeno una deroga → Approvato con deroga */
export function finalStatus(outcomes: (string | null)[]): Status | null {
  if (!outcomes.length || outcomes.some((o) => !o)) return null;
  if (outcomes.includes('non_approvato')) return 'respinto';
  if (outcomes.includes('deroga')) return 'approvato_deroga';
  return 'approvato';
}

export const statusLabel = (s: string, lang: 'it' | 'en' = 'it') => STATUS_LABEL[s as Status]?.[lang] ?? s;
