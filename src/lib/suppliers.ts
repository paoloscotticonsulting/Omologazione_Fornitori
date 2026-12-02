import { all, first, run, nowIso } from './db';
import { createSupplierFolder, spConfigured } from './graph';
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
