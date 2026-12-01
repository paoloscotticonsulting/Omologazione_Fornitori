/**
 * Condizioni di visibilità, condivise tra server e browser.
 * Una lista di condizioni è in AND: la domanda (o sottosezione) è visibile
 * solo se tutte sono vere.
 *   eq     valore uguale a v                 es. {"q":"CSR-001","op":"eq","v":"SI"}
 *   neq    valore diverso da v (anche vuoto) es. {"q":"HSE-001","op":"neq","v":"SI"}
 *   in     valore tra quelli elencati in v (separati da |)
 *   filled domanda compilata
 *   empty  domanda non compilata
 */
export type Cond = { q: string; op: 'eq' | 'neq' | 'in' | 'filled' | 'empty'; v?: string };

export const OPERATORS: Record<Cond['op'], string> = {
  eq: 'è uguale a', neq: 'è diverso da', in: 'è uno tra (a|b)', filled: 'è compilata', empty: 'non è compilata',
};

export function parseConds(raw: unknown): Cond[] {
  if (!raw) return [];
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(v) ? v.filter((c) => c && typeof c.q === 'string' && c.op in OPERATORS) : [];
  } catch { return []; }
}

export function evalConds(conds: Cond[], getVal: (code: string) => string): boolean {
  return conds.every((c) => {
    const val = (getVal(c.q) ?? '').trim();
    const v = (c.v ?? '').trim();
    switch (c.op) {
      case 'eq': return val.toUpperCase() === v.toUpperCase();
      case 'neq': return val.toUpperCase() !== v.toUpperCase();
      case 'in': return v.split('|').map((s) => s.trim().toUpperCase()).includes(val.toUpperCase());
      case 'filled': return val !== '';
      case 'empty': return val === '';
      default: return true;
    }
  });
}
