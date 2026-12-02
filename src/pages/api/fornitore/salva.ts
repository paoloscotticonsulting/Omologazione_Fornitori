import type { APIRoute } from 'astro';
import { json } from '../../../lib/http';
import { run } from '../../../lib/db';
import { loadSupplierContext } from '../../../lib/questionnaire';
import { refreshAndNotify } from '../../../lib/reviews';
import { EDITABLE, type Status } from '../../../lib/status';
import { markStarted } from '../../../lib/suppliers';

export const POST: APIRoute = async ({ request, locals, url }) => {
  const auth = locals.auth;
  if (auth?.kind !== 'supplier') return json({ error: 'forbidden' }, 403);
  const ctx = await loadSupplierContext(auth.supplierId);
  if (!ctx || !EDITABLE.includes(ctx.supplier.status as Status)) return json({ error: 'locked' }, 409);
  const body = await request.json().catch(() => null);
  const answers = body?.answers;
  if (!answers || typeof answers !== 'object') return json({ error: 'bad_request' }, 400);

  // Le sezioni già valutate non sono più modificabili
  const allowed = new Map(ctx.items.filter((i) => !ctx.locked.has(i.top.code)).map((i) => [i.q.code, i.q]));
  const stmts = [];
  for (const [code, raw] of Object.entries(answers)) {
    const q = allowed.get(code);
    if (!q || q.type === 'file') continue;
    let v = String(raw ?? '').slice(0, 20000);
    if (q.type === 'yesno' && v && v !== 'SI' && v !== 'NO') continue;
    if (q.type === 'select' && v && !(q.options?.options ?? []).includes(v)) continue;
    if (q.type === 'acknowledge') v = v === '1' ? '1' : '';
    if (q.type === 'contacts' || q.type === 'fields') { try { if (v) JSON.parse(v); } catch { continue; } }
    stmts.push([auth.supplierId, code, v, auth.email]);
  }
  for (const p of stmts) {
    await run(`INSERT INTO answers (supplier_id, question_code, value, updated_by, updated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(supplier_id, question_code) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = CURRENT_TIMESTAMP`, ...p);
  }
  if (stmts.length) await markStarted(auth.supplierId, auth.email);
  return json({ ok: true, saved: stmts.length, progress: await refreshAndNotify(auth.supplierId, url.origin) });
};
