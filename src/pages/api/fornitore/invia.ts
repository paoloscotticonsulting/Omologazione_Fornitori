import type { APIRoute } from 'astro';
import { json } from '../../../lib/http';
import { loadSupplierContext, validate, refreshProgress } from '../../../lib/questionnaire';
import { EDITABLE, type Status } from '../../../lib/status';
import { setStatus } from '../../../lib/suppliers';

export const POST: APIRoute = async ({ locals }) => {
  const auth = locals.auth;
  if (auth?.kind !== 'supplier') return json({ error: 'forbidden' }, 403);
  const ctx = await loadSupplierContext(auth.supplierId);
  if (!ctx || !EDITABLE.includes(ctx.supplier.status as Status)) return json({ error: 'locked' }, 409);
  const missing = validate(ctx.items, ctx.visible, ctx.answers, ctx.files, ctx.lang);
  if (missing.length) return json({ error: 'incomplete', missing }, 422);
  await refreshProgress(auth.supplierId);
  await setStatus(auth.supplierId, 'inviato', auth.email);
  return json({ ok: true });
};
