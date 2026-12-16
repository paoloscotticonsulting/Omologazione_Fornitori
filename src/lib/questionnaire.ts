import { all, first, run } from './db';
import { sha256 } from './crypto';
import { evalConds, parseConds, type Cond } from './conditions';

export type Lang = 'it' | 'en';

export const QUESTION_TYPES: Record<string, string> = {
  text: 'Testo breve', textarea: 'Testo lungo', email: 'E-mail', number: 'Numero', date: 'Data',
  yesno: 'Sì / No', select: 'Elenco valori', contacts: 'Tabella contatti', fields: 'Campi multipli',
  file: 'Allegato', acknowledge: 'Presa visione documento',
};
export const QUESTION_TYPES_EN: Record<string, string> = {
  text: 'Short text', textarea: 'Long text', email: 'E-mail', number: 'Number', date: 'Date',
  yesno: 'Yes / No', select: 'List of values', contacts: 'Contacts table', fields: 'Multiple fields',
  file: 'Attachment', acknowledge: 'Document acknowledgement',
};
export const qTypeLabel = (t: string, lang: 'it' | 'en' = 'it') => (lang === 'en' ? QUESTION_TYPES_EN : QUESTION_TYPES)[t] ?? t;

export interface Section {
  code: string; parent_code: string | null; label_it: string; label_en: string | null; sort: number; conditions: Cond[];
}
export interface Question {
  code: string; section_code: string; group_label: string | null; group_label_en?: string | null; sort: number; type: string;
  text_it: string; text_en: string | null; help_it: string | null; help_en: string | null;
  options: any; default_value: string | null; required: number; show_it: number; show_en: number;
  tags: string[]; conditions: Cond[]; requires_expiry: number;
}
export interface Snapshot { sections: Section[]; questions: Question[] }
export interface FileRow { id: number; question_code: string; name: string; size: number; expiry_date: string | null; uploaded_at: string; sp_web_url: string | null }

const splitTags = (s: string | null | undefined) => (s ?? '').split(',').map((t) => t.trim().toUpperCase()).filter(Boolean);

export function parseOptions(raw: unknown) {
  if (!raw) return {};
  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return {}; }
}

/** Questionario "vivo" (quello modificabile in admin) */
export async function loadLive(includeInactive = false): Promise<Snapshot> {
  const sections = await all<any>('SELECT * FROM sections WHERE active = 1 ORDER BY sort');
  const questions = await all<any>(
    `SELECT * FROM questions ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY section_code, sort`);
  return {
    sections: sections.map((s) => ({
      code: s.code, parent_code: s.parent_code, label_it: s.label_it, label_en: s.label_en, sort: s.sort,
      conditions: parseConds(s.conditions),
    })),
    questions: questions.map((q) => ({
      code: q.code, section_code: q.section_code, group_label: q.group_label, group_label_en: q.group_label_en ?? null, sort: q.sort, type: q.type,
      text_it: q.text_it, text_en: q.text_en, help_it: q.help_it, help_en: q.help_en,
      options: parseOptions(q.options), default_value: q.default_value, required: q.required,
      show_it: q.show_it, show_en: q.show_en, tags: splitTags(q.tags), conditions: parseConds(q.conditions),
      requires_expiry: q.requires_expiry,
    })),
  };
}

/** Salva (o riusa) la fotografia del questionario corrente e ne restituisce l'id */
export async function createSnapshot(): Promise<number> {
  const content = JSON.stringify(await loadLive());
  const hash = await sha256(content);
  const ex = await first<{ id: number }>('SELECT id FROM snapshots WHERE hash = ?', hash);
  if (ex) return ex.id;
  const r = await run('INSERT INTO snapshots (hash, content) VALUES (?, ?)', hash, content);
  return Number(r.meta.last_row_id);
}

const snapCache = new Map<number, Snapshot>();
export async function loadSnapshot(id: number | null): Promise<Snapshot> {
  if (!id) return loadLive();
  if (snapCache.has(id)) return snapCache.get(id)!;
  const row = await first<{ content: string }>('SELECT content FROM snapshots WHERE id = ?', id);
  const snap = row ? (JSON.parse(row.content) as Snapshot) : await loadLive();
  await addMissingEnglish(snap);
  snapCache.set(id, snap);
  return snap;
}

/**
 * Fotografie create prima della traduzione: aggiunge i testi inglesi presi dal questionario corrente,
 * solo per le domande il cui testo italiano è rimasto identico (stessa domanda, stesse opzioni).
 */
async function addMissingEnglish(snap: Snapshot) {
  if (!snap.questions.some((q) => !q.text_en)) return;
  const live = new Map((await all<any>('SELECT code, text_it, text_en, help_en, group_label, group_label_en, options FROM questions')).map((q) => [q.code, q]));
  for (const q of snap.questions) {
    const l = live.get(q.code);
    if (!l || l.text_it !== q.text_it || !l.text_en) continue;
    if (!q.text_en) q.text_en = l.text_en;
    if (!q.help_en && l.help_en) q.help_en = l.help_en;
    if (!q.group_label_en && l.group_label === q.group_label) q.group_label_en = l.group_label_en;
    const lo = parseOptions(l.options), o = q.options ?? {};
    if (Array.isArray(o.roles) && Array.isArray(lo.roles)) {
      for (const r of o.roles) if (!r.label_en) r.label_en = lo.roles.find((x: any) => x.label === r.label)?.label_en;
    }
    if (Array.isArray(o.fields) && !o.fields_en && JSON.stringify(o.fields) === JSON.stringify(lo.fields)) o.fields_en = lo.fields_en;
    if (o.patternMsg && !o.patternMsg_en && o.patternMsg === lo.patternMsg) o.patternMsg_en = lo.patternMsg_en;
    if (o.label_it && !o.label_en && o.label_it === lo.label_it) o.label_en = lo.label_en;
  }
}

export function topSection(code: string, snap: Snapshot): Section | undefined {
  let s = snap.sections.find((x) => x.code === code);
  while (s?.parent_code) s = snap.sections.find((x) => x.code === s!.parent_code);
  return s;
}

export interface Item { q: Question; section: Section; top: Section }
export interface Filter { sections: string[] | null; lang: Lang; tags: string[] | null }

/** Domande pertinenti per un fornitore (sezioni assegnate, lingua, tipologia), in ordine di compilazione */
export function itemsFor(snap: Snapshot, f: Filter): Item[] {
  const items: Item[] = [];
  for (const q of snap.questions) {
    const section = snap.sections.find((s) => s.code === q.section_code);
    const top = topSection(q.section_code, snap);
    if (!section || !top) continue;
    if (f.sections && !f.sections.includes(top.code)) continue;
    if (f.lang === 'it' ? !q.show_it : !q.show_en) continue;
    if (f.tags && q.tags.length && !q.tags.some((t) => f.tags!.includes(t))) continue;
    items.push({ q, section, top });
  }
  return items.sort((a, b) => a.top.sort - b.top.sort || a.q.sort - b.q.sort);
}

// ------------------------------------------------------------------ valori

export function parseJson<T>(v: string | undefined, d: T): T {
  if (!v) return d;
  try { return JSON.parse(v) as T; } catch { return d; }
}

export function isAnswered(q: Question, value: string | undefined, files: FileRow[] = []): boolean {
  const v = (value ?? '').trim();
  switch (q.type) {
    case 'file': return files.length > 0;
    case 'acknowledge': return v === '1';
    case 'contacts': {
      const rows = parseJson<any[]>(v, []);
      const roles: { label: string; required: boolean }[] = q.options?.roles ?? [];
      const filled = (r: any) => r && r.nome?.trim() && r.cognome?.trim() && r.email?.trim();
      const req = roles.filter((r) => r.required);
      if (req.length) return req.every((role) => filled(rows.find((r) => r?.role === role.label)));
      return rows.some(filled);
    }
    case 'fields': {
      const obj = parseJson<Record<string, string>>(v, {});
      const fields: string[] = q.options?.fields ?? [];
      return fields.length > 0 && fields.every((f) => String(obj[f] ?? '').trim() !== '');
    }
    default: return v !== '';
  }
}

/** Valore usato dalle condizioni: per le domande composte basta sapere se sono compilate */
export function condValue(q: Question, value: string | undefined, files: FileRow[] = []): string {
  if (['file', 'contacts', 'fields', 'acknowledge'].includes(q.type)) return isAnswered(q, value, files) ? '1' : '';
  return (value ?? '').trim();
}

export function computeVisible(items: Item[], answers: Map<string, string>, files: Map<string, FileRow[]>): Set<string> {
  const visible = new Set<string>();
  const byCode = new Map(items.map((i) => [i.q.code, i.q]));
  const getVal = (code: string) => {
    const q = byCode.get(code);
    if (!q || !visible.has(code)) return '';
    return condValue(q, answers.get(code), files.get(code));
  };
  for (const { q, section } of items) {
    if (section.parent_code && !evalConds(section.conditions, getVal)) continue;
    if (!evalConds(q.conditions, getVal)) continue;
    visible.add(q.code);
  }
  return visible;
}

export interface Missing { code: string; section: string; text: string; reason: 'required' | 'pattern' }

export function validate(items: Item[], visible: Set<string>, answers: Map<string, string>, files: Map<string, FileRow[]>, lang: Lang): Missing[] {
  const out: Missing[] = [];
  for (const { q, top } of items) {
    if (!visible.has(q.code)) continue;
    const v = answers.get(q.code);
    const base = { code: q.code, section: top.code, text: qText(q, lang) };
    if (q.required && !isAnswered(q, v, files.get(q.code))) { out.push({ ...base, reason: 'required' }); continue; }
    if (q.options?.pattern && v?.trim()) {
      try { if (!new RegExp(q.options.pattern).test(v.trim())) out.push({ ...base, reason: 'pattern' }); } catch { /* regex non valida */ }
    }
  }
  return out;
}

export function progressOf(items: Item[], visible: Set<string>, answers: Map<string, string>, files: Map<string, FileRow[]>) {
  let tot = 0, ok = 0;
  for (const { q } of items) {
    if (!visible.has(q.code) || !q.required) continue;
    tot++;
    if (isAnswered(q, answers.get(q.code), files.get(q.code))) ok++;
  }
  return tot ? Math.round((ok / tot) * 100) : 100;
}

export const qText = (q: Question, lang: Lang) => (lang === 'en' && q.text_en ? q.text_en : q.text_it);
export const qHelp = (q: Question, lang: Lang) => (lang === 'en' && q.help_en ? q.help_en : q.help_it) ?? '';
export const sLabel = (s: Section, lang: Lang) => (lang === 'en' && s.label_en ? s.label_en : s.label_it);

// ------------------------------------------------------------------ contesto fornitore

export async function supplierTags(typeId: number | null): Promise<string[]> {
  if (!typeId) return [];
  const t = await first<{ tags: string }>('SELECT tags FROM supplier_types WHERE id = ?', typeId);
  return splitTags(t?.tags);
}

export async function loadSupplierContext(supplierId: number) {
  const supplier = await first<any>('SELECT * FROM suppliers WHERE id = ?', supplierId);
  if (!supplier) return null;
  const snap = await loadSnapshot(supplier.snapshot_id);
  const lang: Lang = supplier.lang === 'en' ? 'en' : 'it';
  const items = itemsFor(snap, {
    sections: splitTags(supplier.sections), lang, tags: await supplierTags(supplier.type_id),
  });
  const answers = new Map<string, string>();
  for (const a of await all<any>('SELECT question_code, value FROM answers WHERE supplier_id = ?', supplierId)) {
    answers.set(a.question_code, a.value ?? '');
  }
  // Il valore precompilato (es. condizioni di pagamento) vale come risposta finché il fornitore non lo cambia
  for (const it of items) if (it.q.default_value && !answers.has(it.q.code)) answers.set(it.q.code, it.q.default_value);
  const files = new Map<string, FileRow[]>();
  for (const f of await all<FileRow>(
    // Solo i documenti in vigore: esclusi archivio, rinnovi in verifica o rifiutati
    `SELECT id, question_code, name, size, expiry_date, uploaded_at, sp_web_url FROM files WHERE supplier_id = ? AND deleted = 0 AND superseded = 0 AND (review_status IS NULL OR review_status = 'confermato') ORDER BY uploaded_at`,
    supplierId)) {
    if (!files.has(f.question_code)) files.set(f.question_code, []);
    files.get(f.question_code)!.push(f);
  }
  const visible = computeVisible(items, answers, files);
  const reviews = new Map<string, SectionReview>();
  for (const r of await all<SectionReview>('SELECT * FROM section_reviews WHERE supplier_id = ?', supplierId)) reviews.set(r.section_code, r);
  /** Sezioni già valutate: non più modificabili dal fornitore finché Chromavis non le riapre */
  const locked = new Set([...reviews.values()].filter((r) => r.outcome).map((r) => r.section_code));
  return { supplier, snap, lang, items, answers, files, visible, reviews, locked };
}

export interface SectionReview {
  supplier_id: number; section_code: string; progress: number; outcome: string | null; note: string | null;
  reviewer: string | null; reviewed_at: string | null; notified_at: string | null;
}

/** Percentuale di domande obbligatorie completate per ogni sezione principale */
export function sectionProgress(items: Item[], visible: Set<string>, answers: Map<string, string>, files: Map<string, FileRow[]>) {
  const out = new Map<string, { label: string; tot: number; ok: number; pct: number }>();
  for (const it of items) {
    if (!out.has(it.top.code)) out.set(it.top.code, { label: sLabel(it.top, 'it'), tot: 0, ok: 0, pct: 100 });
    if (!visible.has(it.q.code) || !it.q.required) continue;
    const s = out.get(it.top.code)!;
    s.tot++;
    if (isAnswered(it.q, answers.get(it.q.code), files.get(it.q.code))) s.ok++;
  }
  for (const s of out.values()) s.pct = s.tot ? Math.round((s.ok / s.tot) * 100) : 100;
  return out;
}

export async function refreshProgress(supplierId: number) {
  const ctx = await loadSupplierContext(supplierId);
  if (!ctx) return 0;
  if ((ctx.supplier as any).legacy_id != null && !ctx.supplier.snapshot_id) return 100; // vecchia gestione: omologazione già completa
  const p = progressOf(ctx.items, ctx.visible, ctx.answers, ctx.files);
  await run('UPDATE suppliers SET progress = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', p, supplierId);
  for (const [code, s] of sectionProgress(ctx.items, ctx.visible, ctx.answers, ctx.files)) {
    await run(`INSERT INTO section_reviews (supplier_id, section_code, progress) VALUES (?,?,?)
      ON CONFLICT(supplier_id, section_code) DO UPDATE SET progress = excluded.progress`, supplierId, code, s.pct);
  }
  return p;
}

/** Testo leggibile di una risposta (per riepilogo ed export) */
export function displayValue(q: Question, value: string | undefined, lang: Lang = 'it'): string {
  const v = (value ?? '').trim();
  if (!v) return '';
  switch (q.type) {
    case 'yesno': return v === 'SI' ? (lang === 'en' ? 'Yes' : 'Sì') : v === 'NO' ? 'No' : v;
    case 'acknowledge': return v === '1' ? (lang === 'en' ? 'Acknowledged' : 'Presa visione confermata') : '';
    case 'contacts':
      return parseJson<any[]>(v, [])
        .filter((r) => r && (r.nome || r.cognome || r.email || r.telefono))
        .map((r) => `${r.role}: ${[r.nome, r.cognome].filter(Boolean).join(' ')} ${r.email ?? ''} ${r.telefono ?? ''}`.replace(/\s+/g, ' ').trim())
        .join('\n');
    case 'fields': {
      const o = parseJson<Record<string, string>>(v, {});
      return (q.options?.fields ?? []).map((f: string) => `${f}: ${o[f] ?? ''}`).join('; ');
    }
    case 'date': return v.split('-').reverse().join('/');
    default: return v;
  }
}
