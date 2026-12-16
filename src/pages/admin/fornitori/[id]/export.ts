import type { APIRoute } from 'astro';
import { loadSupplierContext, qText, sLabel, displayValue } from '../../../../lib/questionnaire';
import { statusLabel, outcomeLabel } from '../../../../lib/status';
import { buildXlsx, xlsxResponse } from '../../../../lib/xlsx';
import { all, first } from '../../../../lib/db';
import { fmtDate } from '../../../../lib/admin';
import { bi } from '../../../../lib/i18n';

export const GET: APIRoute = async ({ params, locals, url }) => {
  if (locals.auth?.kind !== 'user') return new Response('Forbidden', { status: 403 });
  const ctx = await loadSupplierContext(Number(params.id));
  if (!ctx) return new Response('Not found', { status: 404 });
  const { supplier: s, items, answers, files, visible } = ctx;
  const lang = locals.lang;
  const tr = bi(lang);
  const yn = (b: boolean) => (b ? tr('Sì', 'Yes') : 'No');
  const type = s.type_id ? await first<any>('SELECT label FROM supplier_types WHERE id = ?', s.type_id) : null;
  const contacts = await all<any>('SELECT email FROM supplier_contacts WHERE supplier_id = ? ORDER BY position', s.id);
  const anag = [
    [tr('Campo', 'Field'), tr('Valore', 'Value')],
    [tr('Ragione sociale', 'Company name'), s.name], [tr('Tipologia', 'Supplier type'), type?.label ?? ''], [tr('Lingua', 'Language'), s.lang.toUpperCase()],
    [tr('Stato', 'Status'), statusLabel(s.status, lang)], [tr('Codificato', 'Coded'), yn(!!s.coded)], [tr('Codice Oracle', 'Oracle code'), s.oracle_code ?? ''],
    [tr('Sezioni', 'Sections'), s.sections], [tr('E-mail di accesso', 'Access e-mails'), contacts.map((c) => c.email).join(', ')],
    [tr('Completamento', 'Completion'), `${s.progress}%`], [tr('Invitato il', 'Invited on'), fmtDate(s.invited_at)], [tr('Inviato il', 'Submitted on'), fmtDate(s.submitted_at)],
    [tr('Cartella SharePoint', 'SharePoint folder'), s.sp_folder_url ?? ''], [tr('Estratto il', 'Exported on'), fmtDate(new Date().toISOString())],
  ];
  const tops = [...new Map(items.map((i) => [i.top.code, i.top])).values()];
  const secs: any[][] = [[tr('Sezione', 'Section'), tr('Completamento %', 'Completion %'), tr('Esito', 'Result'), tr('Nota', 'Note'), tr('Valutata da', 'Evaluated by'), tr('Valutata il', 'Evaluated on')]];
  for (const t of tops) {
    const r = ctx.reviews.get(t.code);
    secs.push([sLabel(t, lang), r?.progress ?? 0, outcomeLabel(r?.outcome, lang), r?.note ?? '', r?.reviewer ?? '', fmtDate(r?.reviewed_at)]);
  }
  const rows: any[][] = [[tr('Sezione', 'Section'), tr('Sottosezione', 'Subsection'), tr('Codice', 'Code'), tr('Domanda', 'Question'), tr('Obbligatoria', 'Mandatory'), tr('Pertinente', 'Applicable'), tr('Risposta', 'Answer'), tr('Allegati', 'Attachments'), tr('Scadenze allegati', 'Attachment expiry dates')]];
  for (const it of items) {
    const fl = files.get(it.q.code) ?? [];
    rows.push([
      sLabel(it.top, lang), it.section.parent_code ? sLabel(it.section, lang) : '', it.q.code, qText(it.q, lang),
      yn(!!it.q.required), yn(visible.has(it.q.code)),
      displayValue(it.q, answers.get(it.q.code), lang),
      fl.map((f) => `${f.name}${f.sp_web_url ? ` (${f.sp_web_url})` : ''}`).join('\n'),
      fl.map((f) => fmtDate(f.expiry_date)).filter(Boolean).join('\n'),
    ]);
  }
  const data = buildXlsx([
    { name: tr('Anagrafica', 'Master data'), rows: anag, widths: [24, 70] },
    { name: tr('Valutazione sezioni', 'Section evaluation'), rows: secs, widths: [36, 16, 22, 60, 34, 14] },
    { name: tr('Risposte', 'Answers'), rows, widths: [22, 16, 10, 70, 11, 10, 50, 50, 16] },
  ]);
  return xlsxResponse(data, `${tr('omologazione', 'qualification')}_${s.name}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
