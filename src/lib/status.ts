export const STATUSES = [
  'da_invitare', 'invitato', 'in_compilazione', 'inviato', 'in_revisione', 'integrazione', 'approvato', 'respinto',
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, { it: string; en: string }> = {
  da_invitare: { it: 'Da invitare', en: 'Not invited' },
  invitato: { it: 'Invitato', en: 'Invited' },
  in_compilazione: { it: 'In compilazione', en: 'In progress' },
  inviato: { it: 'Inviato', en: 'Submitted' },
  in_revisione: { it: 'In revisione', en: 'Under review' },
  integrazione: { it: 'Richiesta integrazione', en: 'Additional information requested' },
  approvato: { it: 'Approvato', en: 'Approved' },
  respinto: { it: 'Respinto', en: 'Rejected' },
};

/** Il fornitore può modificare le risposte solo in questi stati */
export const EDITABLE: Status[] = ['invitato', 'in_compilazione', 'integrazione'];

export type Action = 'take' | 'reopen' | 'approve' | 'reject';

export const ACTIONS: Record<Action, { label: string; from: Status[]; to: Status; adminOnly: boolean; needsNote: boolean }> = {
  take: { label: 'Prendi in carico', from: ['inviato'], to: 'in_revisione', adminOnly: false, needsNote: false },
  reopen: { label: 'Richiedi integrazione', from: ['inviato', 'in_revisione', 'approvato', 'respinto'], to: 'integrazione', adminOnly: false, needsNote: true },
  approve: { label: 'Approva omologazione', from: ['inviato', 'in_revisione'], to: 'approvato', adminOnly: true, needsNote: false },
  reject: { label: 'Respingi', from: ['inviato', 'in_revisione'], to: 'respinto', adminOnly: true, needsNote: true },
};

export const statusLabel = (s: string, lang: 'it' | 'en' = 'it') => STATUS_LABEL[s as Status]?.[lang] ?? s;
