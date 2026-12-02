import type { APIRoute } from 'astro';
import { all } from '../../lib/db';
import { loadSupplierContext, qText, sLabel, displayValue } from '../../lib/questionnaire';
import { statusLabel, outcomeLabel } from '../../lib/status';
import { buildXlsx, xlsxResponse } from '../../lib/xlsx';
import { fmtDate } from '../../lib/admin';

export const GET: APIRoute = async ({ locals }) => {
  if (locals.auth?.kind !== 'user') return new Response('Forbidden', { status: 403 });
  const sup = await all<any>(
    `SELECT s.*, t.label type_label, (SELECT GROUP_CONCAT(email, ', ') FROM supplier_contacts c WHERE c.supplier_id = s.id) emails
     FROM suppliers s LEFT JOIN supplier_types t ON t.id = s.type_id ORDER BY s.name`);
  const list: any[][] = [['ID', 'Ragione sociale', 'Tipologia', 'Lingua', 'Stato', 'Codificato', 'Codice Oracle', 'Sezioni', 'E-mail di accesso', 'Completamento %', 'Creato il', 'Invitato il', 'Inviato il', 'Chiuso il', 'Cartella SharePoint']];
  const ans: any[][] = [['Fornitore', 'Sezione', 'Codice', 'Domanda', 'Risposta', 'Allegati']];
  const att: any[][] = [['Fornitore', 'Codice domanda', 'File', 'Scadenza', 'Caricato il', 'Link SharePoint']];
  const sev: any[][] = [['Fornitore', 'Sezione', 'Completamento %', 'Esito', 'Nota', 'Valutata da', 'Valutata il']];
  const revs = await all<any>('SELECT r.*, s.name, s.sections FROM section_reviews r JOIN suppliers s ON s.id = r.supplier_id ORDER BY s.name, r.section_code');
  for (const r of revs) if (String(r.sections).split(',').includes(r.section_code))
    sev.push([r.name, r.section_code, r.progress, outcomeLabel(r.outcome), r.note ?? '', r.reviewer ?? '', fmtDate(r.reviewed_at)]);
  for (const s of sup) {
    list.push([s.id, s.name, s.type_label ?? '', s.lang.toUpperCase(), statusLabel(s.status), s.coded ? 'Sì' : 'No', s.oracle_code ?? '', s.sections,
      s.emails ?? '', s.progress, fmtDate(s.created_at), fmtDate(s.invited_at), fmtDate(s.submitted_at), fmtDate(s.closed_at), s.sp_folder_url ?? '']);
    if (s.status === 'da_invitare') continue;
    const ctx = await loadSupplierContext(s.id);
    if (!ctx) continue;
    for (const it of ctx.items) {
      if (!ctx.visible.has(it.q.code)) continue;
      const fl = ctx.files.get(it.q.code) ?? [];
      ans.push([s.name, sLabel(it.top, 'it'), it.q.code, qText(it.q, ctx.lang), displayValue(it.q, ctx.answers.get(it.q.code), 'it'), fl.map((f) => f.name).join('\n')]);
      for (const f of fl) att.push([s.name, it.q.code, f.name, fmtDate(f.expiry_date), fmtDate(f.uploaded_at), f.sp_web_url ?? '']);
    }
  }
  return xlsxResponse(buildXlsx([
    { name: 'Fornitori', rows: list, widths: [6, 36, 20, 7, 18, 10, 14, 30, 40, 14, 12, 12, 12, 12, 50] },
    { name: 'Risposte', rows: ans, widths: [30, 22, 10, 70, 50, 40] },
    { name: 'Valutazione sezioni', rows: sev, widths: [30, 10, 14, 22, 50, 30, 12] },
    { name: 'Allegati', rows: att, widths: [30, 12, 40, 12, 12, 60] },
  ]), `omologazione_fornitori_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
