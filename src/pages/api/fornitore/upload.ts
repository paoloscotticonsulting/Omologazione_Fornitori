import type { APIRoute } from 'astro';
import { json } from '../../../lib/http';
import { run } from '../../../lib/db';
import { cfg } from '../../../lib/config';
import { loadSupplierContext } from '../../../lib/questionnaire';
import { refreshAndNotify } from '../../../lib/reviews';
import { EDITABLE, type Status } from '../../../lib/status';
import { ensureFolder, markStarted } from '../../../lib/suppliers';
import { safeName, uploadFile } from '../../../lib/graph';

const ALLOWED = /\.(pdf|jpe?g|png|docx?|xlsx?|zip)$/i;

export const POST: APIRoute = async ({ request, locals, url }) => {
  const auth = locals.auth;
  if (auth?.kind !== 'supplier') return json({ error: 'forbidden' }, 403);
  const en = locals.lang === 'en';
  const ctx = await loadSupplierContext(auth.supplierId);
  if (!ctx || !EDITABLE.includes(ctx.supplier.status as Status)) return json({ error: 'locked' }, 409);

  const fd = await request.formData().catch(() => null);
  const code = String(fd?.get('code') ?? '');
  const file = fd?.get('file');
  const expiry = String(fd?.get('expiry') ?? '');
  const item = ctx.items.find((i) => i.q.code === code && i.q.type === 'file' && !ctx.locked.has(i.top.code));
  if (!item || !(file instanceof File) || !file.size) return json({ error: 'bad_request', message: en ? 'Choose a file.' : 'Scegli un file.' }, 400);
  if (file.size > cfg().maxUploadMb * 1024 * 1024) {
    return json({ error: 'too_big', message: en ? `Maximum size ${cfg().maxUploadMb} MB.` : `Dimensione massima ${cfg().maxUploadMb} MB.` }, 400);
  }
  if (!ALLOWED.test(file.name)) {
    return json({ error: 'type', message: en ? 'Allowed formats: PDF, images, Word, Excel, ZIP.' : 'Formati ammessi: PDF, immagini, Word, Excel, ZIP.' }, 400);
  }
  const today = new Date().toISOString().slice(0, 10);
  if (item.q.requires_expiry) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return json({ error: 'expiry', message: en ? 'Enter the expiry date.' : 'Indica la data di scadenza.' }, 400);
    if (expiry < today) return json({ error: 'expired', message: en ? 'The document has expired.' : 'Il documento è scaduto.' }, 400);
  }
  try {
    const folderId = await ensureFolder(auth.supplierId);
    const name = safeName(file.name, 150);
    const up = await uploadFile(folderId, item.top.code, `${code}_${name}`, await file.arrayBuffer(), file.type);
    const r = await run(
      `INSERT INTO files (supplier_id, question_code, name, size, mime, sp_item_id, sp_web_url, expiry_date, uploaded_by) VALUES (?,?,?,?,?,?,?,?,?)`,
      auth.supplierId, code, name, file.size, file.type, up.id, up.webUrl, item.q.requires_expiry ? expiry : (expiry || null), auth.email);
    await markStarted(auth.supplierId, auth.email);
    return json({
      ok: true, progress: await refreshAndNotify(auth.supplierId, url.origin),
      file: { id: Number(r.meta.last_row_id), name, expiry_date: item.q.requires_expiry ? expiry : null },
    });
  } catch (e) {
    console.error('upload', e);
    return json({ error: 'upload', message: en ? 'Upload failed. Try again.' : 'Caricamento non riuscito. Riprova.' }, 502);
  }
};
