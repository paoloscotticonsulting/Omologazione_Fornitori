import type { APIRoute } from 'astro';
import { json } from '../../../../lib/http';
import { first, run } from '../../../../lib/db';
import { refreshAndNotify } from '../../../../lib/reviews';
import { loadSupplierContext } from '../../../../lib/questionnaire';
import { EDITABLE, type Status } from '../../../../lib/status';
import { deleteItem } from '../../../../lib/graph';

export const DELETE: APIRoute = async ({ params, locals, url }) => {
  const auth = locals.auth;
  if (auth?.kind !== 'supplier') return json({ error: 'forbidden' }, 403);
  const f = await first<any>(
    `SELECT f.id, f.sp_item_id, f.question_code, s.status FROM files f JOIN suppliers s ON s.id = f.supplier_id
     WHERE f.id = ? AND f.supplier_id = ? AND f.deleted = 0`, Number(params.id), auth.supplierId);
  if (!f) return json({ error: 'not_found' }, 404);
  if (!EDITABLE.includes(f.status as Status)) return json({ error: 'locked' }, 409);
  const ctx = await loadSupplierContext(auth.supplierId);
  const item = ctx?.items.find((i) => i.q.code === f.question_code);
  if (!item || ctx!.locked.has(item.top.code)) return json({ error: 'locked' }, 409);
  try { if (f.sp_item_id) await deleteItem(f.sp_item_id); } catch (e) { console.error('delete sp', e); }
  await run('UPDATE files SET deleted = 1 WHERE id = ?', f.id);
  return json({ ok: true, progress: await refreshAndNotify(auth.supplierId, url.origin) });
};
