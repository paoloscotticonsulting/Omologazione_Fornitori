import type { APIRoute } from 'astro';
import { loadSupplierContext, qText, sLabel, displayValue } from '../../../../lib/questionnaire';
import { statusLabel, outcomeLabel } from '../../../../lib/status';
import { buildXlsx, xlsxResponse } from '../../../../lib/xlsx';
import { all, first } from '../../../../lib/db';
import { fmtDate } from '../../../../lib/admin';

export const GET: APIRoute = async ({ params, locals, url }) => {
  if (locals.auth?.kind !== 'user') return new Response('Forbidden', { status: 403 });
  const ctx = await loadSupplierContext(Number(params.id));
  if (!ctx) return new Response('Not found', { status: 404 });
  const { supplier: s, items, answers, files, visible, lang } = ctx;
  const type = s.type_id ? await first<any>('SELECT label FROM supplier_types WHERE id = ?', s.type_id) : null;
  const contacts = await all<any>('SELECT email FROM supplier_contacts WHERE supplier_id = ? ORDER BY position', s.id);
  const anag = [
    ['Campo', 'Valore'],
    ['Ragione sociale', s.name], ['Tipologia', type?.label ?? ''], ['Lingua', s.lang.toUpperCase()],
    ['Stato', statusLabel(s.status)], ['Codificato', s.coded ? 'Sì' : 'No'], ['Codice Oracle', s.oracle_code ?? ''],
    ['Sezioni', s.sections], ['E-mail di accesso', contacts.map((c) => c.email).join(', ')],
    ['Completamento', `${s.progress}%`], ['Invitato il', fmtDate(s.invited_at)], ['Inviato il', fmtDate(s.submitted_at)],
    ['Cartella SharePoint', s.sp_folder_url ?? ''], ['Estratto il', fmtDate(new Date().toISOString())],
  ];
  const tops = [...new Map(items.map((i) => [i.top.code, i.top])).values()];
  const secs: any[][] = [['Sezione', 'Completamento %', 'Esito', 'Nota', 'Valutata da', 'Valutata il']];
  for (const t of tops) {
    const r = ctx.reviews.get(t.code);
    secs.push([sLabel(t, 'it'), r?.progress ?? 0, outcomeLabel(r?.outcome), r?.note ?? '', r?.reviewer ?? '', fmtDate(r?.reviewed_at)]);
  }
  const rows: any[][] = [['Sezione', 'Sottosezione', 'Codice', 'Domanda', 'Obbligatoria', 'Pertinente', 'Risposta', 'Allegati', 'Scadenze allegati']];
  for (const it of items) {
    const fl = files.get(it.q.code) ?? [];
    rows.push([
      sLabel(it.top, 'it'), it.section.parent_code ? sLabel(it.section, 'it') : '', it.q.code, qText(it.q, lang),
      it.q.required ? 'Sì' : 'No', visible.has(it.q.code) ? 'Sì' : 'No',
      displayValue(it.q, answers.get(it.q.code), 'it'),
      fl.map((f) => `${f.name}${f.sp_web_url ? ` (${f.sp_web_url})` : ''}`).join('\n'),
      fl.map((f) => fmtDate(f.expiry_date)).filter(Boolean).join('\n'),
    ]);
  }
  const data = buildXlsx([
    { name: 'Anagrafica', rows: anag, widths: [24, 70] },
    { name: 'Valutazione sezioni', rows: secs, widths: [36, 16, 22, 60, 34, 14] },
    { name: 'Risposte', rows, widths: [22, 16, 10, 70, 11, 10, 50, 50, 16] },
  ]);
  return xlsxResponse(data, `omologazione_${s.name}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
