import { all, first, run, nowIso } from './db';
import { CURRENT_FILE } from './files';
import { loadSnapshot, qText, topSection, type Lang } from './questionnaire';
import { contactsOf } from './suppliers';
import { internalRecipients } from './reviews';
import { mailRenewalInternal, mailRenewalSupplier, mailRenewalUploaded, mailRenewalRejected, type DocLine } from './mail';
import { ensureFolder } from './suppliers';
import { safeName, uploadFile } from './graph';
import { canReview } from './reviews';
import type { AuthContext } from './auth';
import { isLegacyCode, legacyLabel, legacyMailFilter, legacyType, LEGACY_FOLDER, LEGACY_SECTION } from './legacy';

/** Giorni di preavviso: un avviso per ogni soglia, più quello del giorno di scadenza */
export const STAGES = [60, 30, 7, 0] as const;

export const todayIso = () => new Date().toISOString().slice(0, 10);

export function daysLeft(expiry: string, today = todayIso()) {
  return Math.round((Date.parse(expiry.slice(0, 10)) - Date.parse(today)) / 86400_000);
}

/** Soglia di avviso raggiunta: 60, 30, 7 oppure 0 (scaduto o in scadenza oggi) */
export function stageFor(days: number): number | null {
  if (days > 60) return null;
  if (days <= 0) return 0;
  if (days <= 7) return 7;
  if (days <= 30) return 30;
  return 60;
}

/** Rinnovo già caricato (in verifica o confermato) per un documento */
const HAS_RENEWAL = `EXISTS (SELECT 1 FROM files n WHERE n.replaces_id = f.id AND n.deleted = 0 AND n.review_status IN ('da_verificare', 'confermato'))`;

/** Testo della domanda e sezione principale di un documento, dalla versione del questionario del fornitore */
export async function docInfo(snapshotId: number | null, questionCode: string, lang: Lang) {
  if (isLegacyCode(questionCode)) {
    // documento della gestione precedente: verificato dai responsabili della sezione indicata (NDA → FIN, DURC → HSE)
    const t = await legacyType(questionCode);
    return { label: legacyLabel(t, questionCode, lang), section: t?.section_code ?? LEGACY_SECTION, folder: LEGACY_FOLDER, legacy: true };
  }
  const snap = await loadSnapshot(snapshotId);
  const q = snap.questions.find((x) => x.code === questionCode);
  const top = q ? topSection(q.section_code, snap) : undefined;
  const section = top?.code ?? questionCode.split('-')[0];
  return { label: q ? qText(q, lang) : questionCode, section, folder: section, legacy: false };
}

const short = (s: string, n = 140) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/**
 * Controllo giornaliero: per ogni documento in vigore che ha raggiunto una nuova soglia (60, 30, 7 giorni, scadenza)
 * manda una mail al fornitore e una ai responsabili della sezione. Ogni soglia viene inviata una sola volta.
 */
export async function runRenewalReminders(origin: string) {
  const today = todayIso();
  const rows = await all<any>(
    `SELECT f.id, f.supplier_id, f.question_code, f.name, f.sp_item_id, f.expiry_date, s.name AS supplier, s.lang, s.snapshot_id
     FROM files f JOIN suppliers s ON s.id = f.supplier_id
     WHERE ${CURRENT_FILE} AND f.expiry_date IS NOT NULL AND s.status <> 'da_invitare' AND s.inactive = 0 AND ${await legacyMailFilter()}
       AND f.expiry_date <= date(?, '+60 days') AND NOT ${HAS_RENEWAL}`, today);

  type Line = DocLine & { section: string; docIt: string; docEn: string };
  const bySupplier = new Map<number, { name: string; lang: Lang; lines: Line[]; fileIds: { id: number; stage: number }[] }>();
  for (const r of rows) {
    const days = daysLeft(r.expiry_date, today);
    const stage = stageFor(days);
    if (stage === null) continue;
    if (await first('SELECT 1 FROM file_reminders WHERE file_id = ? AND stage = ?', r.id, stage)) continue;
    const lang: Lang = r.lang === 'en' ? 'en' : 'it';
    const info = await docInfo(r.snapshot_id, r.question_code, lang);
    const it = lang === 'it' ? info : await docInfo(r.snapshot_id, r.question_code, 'it');
    const en = lang === 'en' ? info : await docInfo(r.snapshot_id, r.question_code, 'en');
    if (!bySupplier.has(r.supplier_id)) bySupplier.set(r.supplier_id, { name: r.supplier, lang, lines: [], fileIds: [] });
    const s = bySupplier.get(r.supplier_id)!;
    // documento importato dalla vecchia gestione senza file proprio: è nell'archivio della gestione precedente
    const file = r.sp_item_id ? r.name : lang === 'en' ? 'Previous qualification archive' : 'Archivio gestione precedente';
    s.lines.push({ supplier: r.supplier, doc: short(info.label), docIt: short(it.label), docEn: short(en.label), file, expiry: r.expiry_date, days, section: info.section });
    s.fileIds.push({ id: r.id, stage });
  }

  // Mail ai fornitori
  const internal = new Map<string, { lang: Lang; lines: DocLine[] }>();
  let suppliersMailed = 0, documents = 0;
  for (const [sid, s] of bySupplier) {
    const to = (await contactsOf(sid)).map((c) => c.email);
    try {
      if (!to.length) continue;
      await mailRenewalSupplier(to, s.name, s.lines, s.lang, origin);
      suppliersMailed++;
    } catch (e) { console.error('mail rinnovo fornitore', sid, e); continue; }   // ritenta domani
    for (const f of s.fileIds) { await run('INSERT OR IGNORE INTO file_reminders (file_id, stage, sent_at) VALUES (?,?,?)', f.id, f.stage, nowIso()); documents++; }
    for (const l of s.lines) {
      for (const [ul, emails] of await internalRecipients(l.section)) {
        for (const e of emails) {
          if (!internal.has(e)) internal.set(e, { lang: ul, lines: [] });
          internal.get(e)!.lines.push({ ...l, doc: ul === 'en' ? l.docEn : l.docIt });
        }
      }
    }
  }
  // Mail ai responsabili di sezione: una per persona con tutti i documenti delle sue sezioni
  for (const [email, { lang, lines }] of internal) {
    try { await mailRenewalInternal([email], lines, origin, lang); } catch (e) { console.error('mail rinnovo interna', email, e); }
  }
  console.log(`rinnovi: ${documents} documenti, ${suppliersMailed} fornitori, ${internal.size} responsabili`);
  return { documents, suppliers: suppliersMailed, reviewers: internal.size };
}

// ------------------------------------------------------------------ caricamento e verifica dei rinnovi

/** Il fornitore carica la nuova versione di un documento: resta "da verificare" finché il responsabile non la conferma */
export async function uploadRenewal(supplierId: number, oldId: number, file: File, expiry: string | null, actor: string, origin: string) {
  const old = await first<any>(`SELECT f.*, s.name AS supplier, s.snapshot_id FROM files f JOIN suppliers s ON s.id = f.supplier_id
    WHERE f.id = ? AND f.supplier_id = ? AND ${CURRENT_FILE}`, oldId, supplierId);
  if (!old) throw new Error('not_found');
  const info = await docInfo(old.snapshot_id, old.question_code, 'it');
  const folderId = await ensureFolder(supplierId);
  const name = safeName(file.name, 150);
  const up = await uploadFile(folderId, info.folder, `${old.question_code}_${name}`, await file.arrayBuffer(), file.type);
  // un solo rinnovo in verifica alla volta per documento
  await run(`UPDATE files SET deleted = 1 WHERE replaces_id = ? AND review_status = 'da_verificare'`, oldId);
  const r = await run(
    `INSERT INTO files (supplier_id, question_code, name, size, mime, sp_item_id, sp_web_url, expiry_date, uploaded_by, replaces_id, review_status)
     VALUES (?,?,?,?,?,?,?,?,?,?, 'da_verificare')`,
    supplierId, old.question_code, name, file.size, file.type, up.id, up.webUrl, expiry, actor, oldId);
  try {
    for (const [l, to] of await internalRecipients(info.section)) {
      const label = l === 'it' ? info.label : (await docInfo(old.snapshot_id, old.question_code, 'en')).label;
      await mailRenewalUploaded(to, old.supplier, short(label), name, expiry ?? '', origin, l);
    }
  } catch (e) { console.error('mail rinnovo caricato', e); }
  return { id: Number(r.meta.last_row_id), name, expiry_date: expiry };
}

async function renewalRow(fileId: number) {
  return first<any>(`SELECT f.*, s.name AS supplier, s.lang, s.snapshot_id, s.status FROM files f JOIN suppliers s ON s.id = f.supplier_id
    WHERE f.id = ? AND f.deleted = 0 AND f.review_status = 'da_verificare'`, fileId);
}

/** Responsabili della sezione del documento e amministratori */
export async function canReviewFile(auth: AuthContext | undefined, fileId: number) {
  const f = await first<any>('SELECT f.question_code, s.snapshot_id FROM files f JOIN suppliers s ON s.id = f.supplier_id WHERE f.id = ?', fileId);
  if (!f) return false;
  return canReview(auth, (await docInfo(f.snapshot_id, f.question_code, 'it')).section);
}

export async function confirmRenewal(fileId: number, actor: string) {
  const f = await renewalRow(fileId);
  if (!f) return false;
  await run(`UPDATE files SET review_status = 'confermato', reviewed_by = ?, reviewed_at = ? WHERE id = ?`, actor, nowIso(), fileId);
  if (f.replaces_id) await run('UPDATE files SET superseded = 1 WHERE id = ?', f.replaces_id);
  await run('INSERT INTO status_history (supplier_id, from_status, to_status, note, actor) VALUES (?,?,?,?,?)',
    f.supplier_id, f.status, f.status, `Documento rinnovato confermato (${f.question_code}): ${f.name}${f.expiry_date ? `, scadenza ${f.expiry_date.split('-').reverse().join('/')}` : ''}`, actor);
  return true;
}

export async function rejectRenewal(fileId: number, note: string, actor: string, origin: string) {
  const f = await renewalRow(fileId);
  if (!f) return false;
  await run(`UPDATE files SET review_status = 'rifiutato', review_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`, note, actor, nowIso(), fileId);
  await run('INSERT INTO status_history (supplier_id, from_status, to_status, note, actor) VALUES (?,?,?,?,?)',
    f.supplier_id, f.status, f.status, `Documento rinnovato rifiutato (${f.question_code}): ${f.name}. ${note}`, actor);
  const lang: Lang = f.lang === 'en' ? 'en' : 'it';
  const info = await docInfo(f.snapshot_id, f.question_code, lang);
  try { await mailRenewalRejected((await contactsOf(f.supplier_id)).map((c) => c.email), f.supplier, short(info.label), note, lang, origin); }
  catch (e) { console.error('mail rinnovo rifiutato', e); }
  return true;
}
