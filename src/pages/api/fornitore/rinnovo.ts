import type { APIRoute } from 'astro';
import { json } from '../../../lib/http';
import { first } from '../../../lib/db';
import { cfg } from '../../../lib/config';
import { CURRENT_FILE } from '../../../lib/files';
import { uploadRenewal, todayIso } from '../../../lib/renewals';

const ALLOWED = /\.(pdf|jpe?g|png|docx?|xlsx?|zip)$/i;

/** Il fornitore carica la nuova versione di un documento (sempre consentito, anche a questionario chiuso) */
export const POST: APIRoute = async ({ request, locals, url }) => {
  const auth = locals.auth;
  if (auth?.kind !== 'supplier') return json({ error: 'forbidden' }, 403);
  const en = locals.lang === 'en';
  const fd = await request.formData().catch(() => null);
  const id = Number(fd?.get('id'));
  const file = fd?.get('file');
  const expiry = String(fd?.get('expiry') ?? '') || null;
  const old = await first<any>(`SELECT f.id, f.expiry_date FROM files f WHERE f.id = ? AND f.supplier_id = ? AND ${CURRENT_FILE}`, id, auth.supplierId);
  if (!old) return json({ error: 'not_found', message: en ? 'Document not found.' : 'Documento non trovato.' }, 404);
  if (!(file instanceof File) || !file.size) return json({ error: 'bad_request', message: en ? 'Choose a file.' : 'Scegli un file.' }, 400);
  if (file.size > cfg().maxUploadMb * 1024 * 1024) return json({ error: 'too_big', message: en ? `Maximum size ${cfg().maxUploadMb} MB.` : `Dimensione massima ${cfg().maxUploadMb} MB.` }, 400);
  if (!ALLOWED.test(file.name)) return json({ error: 'type', message: en ? 'Allowed formats: PDF, images, Word, Excel, ZIP.' : 'Formati ammessi: PDF, immagini, Word, Excel, ZIP.' }, 400);
  if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return json({ error: 'expiry' }, 400);
  if (old.expiry_date && !expiry) return json({ error: 'expiry', message: en ? 'Enter the new expiry date.' : 'Indica la nuova data di scadenza.' }, 400);
  if (expiry && expiry <= todayIso()) return json({ error: 'expiry', message: en ? 'The new expiry date must be after today.' : 'La nuova data di scadenza deve essere successiva a oggi.' }, 400);
  try {
    const f = await uploadRenewal(auth.supplierId, id, file, expiry, auth.email, url.origin);
    return json({ ok: true, file: f });
  } catch (e) {
    console.error('rinnovo', e);
    return json({ error: 'upload', message: en ? 'Upload failed. Try again.' : 'Caricamento non riuscito. Riprova.' }, 502);
  }
};
