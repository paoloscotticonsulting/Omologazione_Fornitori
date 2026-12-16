import { all, db, first, run, nowIso } from './db';
import { createSupplierFolder, deleteItem, spConfigured } from './graph';
import { FINAL, type Status } from './status';

export async function setStatus(supplierId: number, to: string, actor: string, note: string | null = null) {
  const s = await first<{ status: string }>('SELECT status FROM suppliers WHERE id = ?', supplierId);
  if (!s) return;
  const extra = to === 'inviato' ? ', submitted_at = ?' : FINAL.includes(to as Status) ? ', closed_at = ?' : to === 'invitato' ? ', invited_at = ?' : '';
  const params: unknown[] = [to];
  if (extra) params.push(nowIso());
  params.push(supplierId);
  await run(`UPDATE suppliers SET status = ?, updated_at = CURRENT_TIMESTAMP${extra} WHERE id = ?`, ...params);
  await run('INSERT INTO status_history (supplier_id, from_status, to_status, note, actor) VALUES (?,?,?,?,?)',
    supplierId, s.status, to, note, actor);
}

/** Prima attività del fornitore: da "Invitato" a "In compilazione" */
export async function markStarted(supplierId: number, actor: string) {
  const s = await first<{ status: string }>('SELECT status FROM suppliers WHERE id = ?', supplierId);
  if (s?.status === 'invitato') await setStatus(supplierId, 'in_compilazione', actor);
}

/** Crea la cartella SharePoint del fornitore se non esiste ancora */
export async function ensureFolder(supplierId: number): Promise<string> {
  const s = await first<any>('SELECT id, name, sp_folder_id FROM suppliers WHERE id = ?', supplierId);
  if (!s) throw new Error('Fornitore inesistente');
  if (s.sp_folder_id) return s.sp_folder_id;
  if (!spConfigured()) throw new Error('SharePoint non configurato');
  const f = await createSupplierFolder(`${s.name} (${s.id})`);
  await run('UPDATE suppliers SET sp_folder_id = ?, sp_folder_url = ? WHERE id = ?', f.id, f.webUrl, s.id);
  return f.id;
}

export async function contactsOf(supplierId: number) {
  return all<{ id: number; email: string; position: number; last_login: string | null }>(
    'SELECT id, email, position, last_login FROM supplier_contacts WHERE supplier_id = ? ORDER BY position', supplierId);
}

/**
 * Elimina definitivamente un fornitore: prima la cartella SharePoint (con tutti gli allegati, che finiscono nel
 * cestino del sito), poi tutti i dati nel database. Se SharePoint non risponde non cancella nulla, così non restano
 * file orfani.
 */
export async function deleteSupplier(supplierId: number, lang: 'it' | 'en' = 'it'): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const s = await first<any>('SELECT id, name, sp_folder_id FROM suppliers WHERE id = ?', supplierId);
  if (!s) return { ok: false, error: lang === 'en' ? 'Supplier not found.' : 'Fornitore non trovato.' };
  try {
    if (s.sp_folder_id) await deleteItem(s.sp_folder_id);
    else {
      // nessuna cartella registrata: elimina i singoli file caricati
      for (const f of await all<{ sp_item_id: string }>(
        `SELECT sp_item_id FROM files WHERE supplier_id = ? AND sp_item_id IS NOT NULL
         UNION ALL SELECT sp_item_id FROM legacy_files WHERE supplier_id = ? AND sp_item_id IS NOT NULL`, supplierId, supplierId)) {
        await deleteItem(f.sp_item_id);
      }
    }
  } catch (e) {
    console.error('eliminazione SharePoint', supplierId, e);
    return { ok: false, error: lang === 'en' ? 'The SharePoint folder could not be deleted: the supplier has not been deleted. Try again later or check the site permissions.' : 'Non è stato possibile eliminare la cartella su SharePoint: il fornitore non è stato cancellato. Riprova più tardi o verifica i permessi del sito.' };
  }
  const contacts = await all<{ id: number; email: string }>('SELECT id, email FROM supplier_contacts WHERE supplier_id = ?', supplierId);
  const d = db();
  const stmts = [
    d.prepare('DELETE FROM file_reminders WHERE file_id IN (SELECT id FROM files WHERE supplier_id = ?)').bind(supplierId),
    d.prepare('DELETE FROM files WHERE supplier_id = ?').bind(supplierId),
    d.prepare('DELETE FROM legacy_files WHERE supplier_id = ?').bind(supplierId),
    d.prepare('DELETE FROM legacy_map WHERE supplier_id = ?').bind(supplierId),
    d.prepare('DELETE FROM answers WHERE supplier_id = ?').bind(supplierId),
    d.prepare('DELETE FROM section_reviews WHERE supplier_id = ?').bind(supplierId),
    d.prepare('DELETE FROM status_history WHERE supplier_id = ?').bind(supplierId),
    ...contacts.flatMap((c) => [
      d.prepare(`DELETE FROM sessions WHERE kind = 'supplier' AND subject_id = ?`).bind(c.id),
      d.prepare('DELETE FROM otp_codes WHERE email = ?').bind(c.email),
    ]),
    d.prepare('DELETE FROM supplier_contacts WHERE supplier_id = ?').bind(supplierId),
    d.prepare('DELETE FROM suppliers WHERE id = ?').bind(supplierId),
  ];
  await d.batch(stmts);   // tutto o niente
  console.log(`fornitore eliminato: ${s.id} ${s.name}`);
  return { ok: true, name: s.name };
}
