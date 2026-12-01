import type { Cond } from './conditions';
import { OPERATORS } from './conditions';

export function readConds(fd: FormData, prefix = 'c'): Cond[] {
  const qs = fd.getAll(`${prefix}_q`).map(String), ops = fd.getAll(`${prefix}_op`).map(String), vs = fd.getAll(`${prefix}_v`).map(String);
  const out: Cond[] = [];
  qs.forEach((q, i) => {
    if (!q) return;
    const op = (ops[i] in OPERATORS ? ops[i] : 'eq') as Cond['op'];
    out.push(op === 'filled' || op === 'empty' ? { q, op } : { q, op, v: (vs[i] ?? '').trim().toUpperCase() === 'SÌ' ? 'SI' : (vs[i] ?? '').trim() });
  });
  return out;
}
