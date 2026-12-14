import type { APIRoute } from 'astro';
import { all } from '../../lib/db';
import {
  computeVisible, displayValue, itemsFor, loadLive, qText, sLabel,
  type FileRow, type Snapshot,
} from '../../lib/questionnaire';
import { statusLabel, outcomeLabel } from '../../lib/status';
import { buildXlsx, xlsxResponse } from '../../lib/xlsx';
import { fmtDate } from '../../lib/admin';
import { isLegacyCode, isLegacyOnly, legacyTypes } from '../../lib/legacy';

/**
 * Export Excel di tutti i fornitori.
 * I dati sono letti con poche query complessive (non una serie di query per fornitore): con centinaia di fornitori
 * si resta lontani dal limite di query D1 per singola richiesta del Worker.
 */
const split = (s: string | null | undefined) => (s ?? '').split(',').map((t) => t.trim().toUpperCase()).filter(Boolean);
const it = (d: string | null | undefined) => (d ? fmtDate(d) : '');

export const GET: APIRoute = async ({ locals }) => {
  if (locals.auth?.kind !== 'user') return new Response('Forbidden', { status: 403 });

  const sup = await all<any>(
    `SELECT s.*, t.label type_label, t.tags type_tags,
       (SELECT GROUP_CONCAT(email, ', ') FROM supplier_contacts c WHERE c.supplier_id = s.id) emails,
       (SELECT GROUP_CONCAT(legacy_id, ', ') FROM legacy_map m WHERE m.supplier_id = s.id) legacy_ids
     FROM suppliers s LEFT JOIN supplier_types t ON t.id = s.type_id ORDER BY s.name`);

  // risposte e documenti in vigore di tutti i fornitori, in due query
  const answersBy = new Map<number, Map<string, string>>();
  for (const a of await all<any>('SELECT supplier_id, question_code, value FROM answers')) {
    if (!answersBy.has(a.supplier_id)) answersBy.set(a.supplier_id, new Map());
    answersBy.get(a.supplier_id)!.set(a.question_code, a.value ?? '');
  }
  const filesBy = new Map<number, Map<string, (FileRow & { legacy_note?: string })[]>>();
  for (const f of await all<any>(
    `SELECT id, supplier_id, question_code, name, size, expiry_date, uploaded_at, sp_web_url, legacy_note FROM files
     WHERE deleted = 0 AND superseded = 0 AND (review_status IS NULL OR review_status = 'confermato') ORDER BY uploaded_at`)) {
    if (!filesBy.has(f.supplier_id)) filesBy.set(f.supplier_id, new Map());
    const m = filesBy.get(f.supplier_id)!;
    if (!m.has(f.question_code)) m.set(f.question_code, []);
    m.get(f.question_code)!.push(f);
  }

  // fotografie del questionario usate dai fornitori (una query) e questionario corrente solo se serve
  const snapIds = [...new Set(sup.map((s) => s.snapshot_id).filter((x) => x != null))];
  const snaps = new Map<number, Snapshot>();
  if (snapIds.length) {
    for (const r of await all<{ id: number; content: string }>(`SELECT id, content FROM snapshots WHERE id IN (SELECT value FROM json_each(?))`, JSON.stringify(snapIds))) {
      snaps.set(r.id, JSON.parse(r.content));
    }
  }
  let live: Snapshot | null = null;
  const snapOf = async (id: number | null) => (id != null && snaps.has(id) ? snaps.get(id)! : (live ??= await loadLive()));

  const lTypes = await legacyTypes();
  const list: any[][] = [['ID', 'Ragione sociale', 'Tipologia', 'Lingua', 'Stato', 'Codificato', 'Codice Oracle', 'Sezioni', 'E-mail di accesso', 'Completamento %', 'Creato il', 'Invitato il', 'Inviato il', 'Chiuso il', 'NDA', 'ID vecchia gestione', 'Cartella SharePoint']];
  const ans: any[][] = [['Fornitore', 'Sezione', 'Codice', 'Domanda', 'Risposta', 'Allegati']];
  const att: any[][] = [['Fornitore', 'Codice domanda', 'Documento', 'File', 'Scadenza', 'Caricato il', 'Note gestione precedente', 'Link SharePoint']];
  const sev: any[][] = [['Fornitore', 'Sezione', 'Completamento %', 'Esito', 'Nota', 'Valutata da', 'Valutata il']];

  const revs = await all<any>('SELECT r.*, s.name, s.sections FROM section_reviews r JOIN suppliers s ON s.id = r.supplier_id ORDER BY s.name, r.section_code');
  for (const r of revs) if (String(r.sections).split(',').includes(r.section_code))
    sev.push([r.name, r.section_code, r.progress, outcomeLabel(r.outcome), r.note ?? '', r.reviewer ?? '', it(r.reviewed_at)]);

  for (const s of sup) {
    list.push([s.id, s.name, s.type_label ?? '', String(s.lang).toUpperCase(), statusLabel(s.status), s.coded ? 'Sì' : 'No', s.oracle_code ?? '', s.sections,
      s.emails ?? '', s.progress, it(s.created_at), it(s.invited_at), it(s.submitted_at), it(s.closed_at),
      s.legacy_ids ? (s.nda ? 'Sì' : 'No') : '', s.legacy_ids ?? '', s.sp_folder_url ?? '']);
    const files = filesBy.get(s.id) ?? new Map();

    // documenti della vecchia gestione
    for (const [code, fl] of files) {
      if (!isLegacyCode(code)) continue;
      for (const f of fl) att.push([s.name, code, lTypes.get(code)?.label_it ?? code, f.sp_web_url ? f.name : 'Archivio gestione precedente',
        f.expiry_date ? it(f.expiry_date) : 'senza scadenza', it(f.uploaded_at), f.legacy_note ?? '', f.sp_web_url ?? '']);
    }
    if (s.status === 'da_invitare' || isLegacyOnly(s)) continue; // nessun questionario da esportare

    const lang = s.lang === 'en' ? 'en' : 'it';
    const items = itemsFor(await snapOf(s.snapshot_id), { sections: split(s.sections), lang, tags: split(s.type_tags) });
    const answers = new Map(answersBy.get(s.id) ?? []);
    for (const i of items) if (i.q.default_value && !answers.has(i.q.code)) answers.set(i.q.code, i.q.default_value);
    const visible = computeVisible(items, answers, files);
    for (const i of items) {
      if (!visible.has(i.q.code)) continue;
      const fl = files.get(i.q.code) ?? [];
      ans.push([s.name, sLabel(i.top, 'it'), i.q.code, qText(i.q, lang), displayValue(i.q, answers.get(i.q.code), 'it'), fl.map((f: FileRow) => f.name).join('\n')]);
      for (const f of fl) att.push([s.name, i.q.code, qText(i.q, 'it'), f.name, it(f.expiry_date), it(f.uploaded_at), '', f.sp_web_url ?? '']);
    }
  }

  return xlsxResponse(buildXlsx([
    { name: 'Fornitori', rows: list, widths: [6, 36, 20, 7, 18, 10, 14, 30, 40, 14, 12, 12, 12, 12, 7, 16, 50] },
    { name: 'Risposte', rows: ans, widths: [30, 22, 10, 70, 50, 40] },
    { name: 'Valutazione sezioni', rows: sev, widths: [30, 10, 14, 22, 50, 30, 12] },
    { name: 'Documenti', rows: att, widths: [30, 12, 40, 36, 14, 12, 40, 60] },
  ]), `omologazione_fornitori_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
