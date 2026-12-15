import { all, run } from './db';

/** Codice della sezione principale per ogni sezione */
export async function topMap() {
  const secs = await all<any>('SELECT code, parent_code FROM sections');
  const m = new Map<string, string>();
  for (const s of secs) {
    let c = s; while (c?.parent_code) c = secs.find((x) => x.code === c.parent_code);
    m.set(s.code, c?.code ?? s.code);
  }
  return m;
}

/** Domande di una sezione principale (comprese le sottosezioni) in ordine */
export async function questionsOfTop(top: string) {
  const tm = await topMap();
  const codes = [...tm.entries()].filter(([, t]) => t === top).map(([c]) => c);
  if (!codes.length) return [];
  return all<any>(`SELECT * FROM questions WHERE section_code IN (${codes.map(() => '?').join(',')}) ORDER BY sort, id`, ...codes);
}

/** Rinumera l'ordine (10, 20, 30…) all'interno di una sezione principale */
export async function renumber(top: string) {
  const qs = await questionsOfTop(top);
  for (const [i, q] of qs.entries()) if (q.sort !== (i + 1) * 10) await run('UPDATE questions SET sort = ? WHERE id = ?', (i + 1) * 10, q.id);
}

export function optionsToText(type: string, o: any): string {
  if (!o) return '';
  if (type === 'select') return (o.options ?? []).join('\n');
  if (type === 'contacts') return (o.roles ?? []).map((r: any) => r.label + (r.label_en ? ` | ${r.label_en}` : '') + (r.required ? ' *' : '')).join('\n');
  if (type === 'fields') return (o.fields ?? []).map((f: string, i: number) => f + (o.fields_en?.[i] ? ` | ${o.fields_en[i]}` : '')).join('\n');
  return '';
}

export function buildOptions(type: string, fd: FormData): any {
  const lines = String(fd.get('options') ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const s = (k: string) => String(fd.get(k) ?? '').trim();
  switch (type) {
    case 'select': return { options: lines };
    case 'contacts': return {
      roles: lines.map((l) => {
        const required = /\*$/.test(l);
        const [it, en] = l.replace(/\s*\*$/, '').split('|').map((x) => x.trim());
        return { label: it, ...(en ? { label_en: en } : {}), required };
      }),
    };
    case 'fields': {
      const pairs = lines.map((l) => l.split('|').map((x) => x.trim()));
      const fields_en = pairs.map((p) => p[1] ?? '');
      return { fields: pairs.map((p) => p[0]), ...(fields_en.some(Boolean) ? { fields_en } : {}), numeric: fd.get('numeric') === '1' };
    }
    case 'text': return s('pattern') ? { pattern: s('pattern'), patternMsg: s('patternMsg'), patternMsg_en: s('patternMsg_en') } : null;
    case 'acknowledge': return { doc_it: s('doc_it'), doc_en: s('doc_en'), label_it: s('label_it'), label_en: s('label_en') };
    default: return null;
  }
}
