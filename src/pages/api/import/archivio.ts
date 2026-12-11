import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { first, run } from '../../../lib/db';
import { safeName, uploadFile } from '../../../lib/graph';
import { ensureFolder } from '../../../lib/suppliers';
import { LEGACY_FOLDER } from '../../../lib/legacy';

/**
 * Caricamento dell'archivio della gestione precedente (programma scripts/carica_archivio.py).
 * Attivo solo se nel Worker è impostato il secret IMPORT_TOKEN; il programma lo manda come "Authorization: Bearer …".
 *   GET  /api/import/archivio                       → verifica del token
 *   PUT  /api/import/archivio?legacy_id=124&name=ALSCO.zip   corpo = contenuto del file
 * Il fornitore è quello in cui è confluito l'ID della vecchia gestione (tabella legacy_map).
 * Lo stesso file (stesso fornitore, ID, nome e dimensione) non viene caricato due volte.
 */
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

function authorized(request: Request) {
  const token = (env as any).IMPORT_TOKEN as string | undefined;
  if (!token || token.length < 24) return false;
  const h = request.headers.get('Authorization') ?? '';
  const given = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (given.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

export const GET: APIRoute = async ({ request }) => {
  if (!authorized(request)) return json({ error: 'non autorizzato' }, 401);
  const n = await first<{ n: number }>('SELECT COUNT(*) n FROM legacy_map');
  return json({ ok: true, fornitori_importati: n?.n ?? 0 });
};

export const PUT: APIRoute = async ({ request, url }) => {
  if (!authorized(request)) return json({ error: 'non autorizzato' }, 401);
  const legacyId = Number(url.searchParams.get('legacy_id'));
  const rawName = url.searchParams.get('name') ?? '';
  if (!Number.isInteger(legacyId) || legacyId <= 0 || !rawName) return json({ error: 'legacy_id e name obbligatori' }, 400);
  const map = await first<{ supplier_id: number }>('SELECT supplier_id FROM legacy_map WHERE legacy_id = ?', legacyId);
  if (!map) return json({ error: `ID ${legacyId} non presente tra i fornitori importati` }, 404);
  const data = await request.arrayBuffer();
  if (!data.byteLength) return json({ error: 'file vuoto' }, 400);
  const name = safeName(rawName, 180);
  const dup = await first<{ id: number }>('SELECT id FROM legacy_files WHERE supplier_id = ? AND legacy_id = ? AND name = ? AND size = ?',
    map.supplier_id, legacyId, name, data.byteLength);
  if (dup) return json({ ok: true, esito: 'già presente', id: dup.id, supplier_id: map.supplier_id });
  const mime = request.headers.get('Content-Type') || 'application/octet-stream';
  try {
    const folderId = await ensureFolder(map.supplier_id);
    const up = await uploadFile(folderId, LEGACY_FOLDER, name, data, mime);
    const r = await run('INSERT INTO legacy_files (supplier_id, legacy_id, name, size, mime, sp_item_id, sp_web_url) VALUES (?,?,?,?,?,?,?)',
      map.supplier_id, legacyId, name, data.byteLength, mime, up.id, up.webUrl);
    return json({ ok: true, esito: 'caricato', id: Number(r.meta.last_row_id), supplier_id: map.supplier_id });
  } catch (e: any) {
    console.error('import archivio', legacyId, name, e);
    return json({ error: `caricamento su SharePoint non riuscito: ${e?.message ?? e}` }, 502);
  }
};
