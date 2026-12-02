import type { APIRoute } from 'astro';
import { json } from '../../../lib/http';
import { loadSupplierContext, validate } from '../../../lib/questionnaire';
import { refreshAndNotify } from '../../../lib/reviews';
import { EDITABLE, type Status } from '../../../lib/status';
import { setStatus } from '../../../lib/suppliers';
import { first } from '../../../lib/db';

export const POST: APIRoute = async ({ locals, url }) => {
  const auth = locals.auth;
  if (auth?.kind !== 'supplier') return json({ error: 'forbidden' }, 403);
  const ctx = await loadSupplierContext(auth.supplierId);
  if (!ctx || !EDITABLE.includes(ctx.supplier.status as Status)) return json({ error: 'locked' }, 409);
  const missing = validate(ctx.items, ctx.visible, ctx.answers, ctx.files, ctx.lang);
  if (missing.length) return json({ error: 'incomplete', missing }, 422);
  await refreshAndNotify(auth.supplierId, url.origin);
  // Se nel frattempo tutte le sezioni sono già state valutate lo stato finale è già stato calcolato
  const st = await first<{ status: string }>('SELECT status FROM suppliers WHERE id = ?', auth.supplierId);
  if (st && EDITABLE.includes(st.status as Status)) await setStatus(auth.supplierId, 'inviato', auth.email);
  return json({ ok: true });
};
