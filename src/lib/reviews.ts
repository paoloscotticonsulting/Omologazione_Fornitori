import type { AuthContext } from './auth';
import { all, first, run, nowIso } from './db';
import { loadSupplierContext, refreshProgress } from './questionnaire';
import { finalStatus, FINAL, OUTCOME_LABEL, type Outcome, type Status } from './status';
import { setStatus, contactsOf } from './suppliers';
import { mailIntegration, mailSectionReady } from './mail';

/** Utenti attivi responsabili di una sezione principale */
export async function reviewersOf(section: string) {
  return all<{ id: number; email: string; name: string | null; lang: 'it' | 'en' }>(
    `SELECT u.id, u.email, u.name, u.lang FROM users u JOIN user_sections us ON us.user_id = u.id
     WHERE us.section_code = ? AND u.active = 1 ORDER BY u.email`, section);
}

/** Chi riceve le mail interne di una sezione: i responsabili oppure, se non ce ne sono, gli amministratori; raggruppati per lingua */
export async function internalRecipients(section: string): Promise<Map<'it' | 'en', string[]>> {
  let users: { email: string; lang: string }[] = await reviewersOf(section);
  if (!users.length) users = await all<any>('SELECT email, lang FROM users WHERE is_admin = 1 AND active = 1');
  const out = new Map<'it' | 'en', string[]>();
  for (const u of users) {
    const l = u.lang === 'en' ? 'en' : 'it';
    if (!out.has(l)) out.set(l, []);
    out.get(l)!.push(u.email);
  }
  return out;
}

/** Sezioni di cui l'utente è responsabile */
export async function sectionsOfUser(userId: number) {
  return new Set((await all<{ section_code: string }>('SELECT section_code FROM user_sections WHERE user_id = ?', userId)).map((r) => r.section_code));
}

/** Possono valutare i responsabili della sezione e gli amministratori */
export async function canReview(auth: AuthContext | undefined, section: string) {
  if (auth?.kind !== 'user') return false;
  if (auth.isAdmin) return true;
  return !!(await first('SELECT 1 FROM user_sections WHERE user_id = ? AND section_code = ?', auth.userId, section));
}

/** Aggiorna l'avanzamento e manda la mail ai responsabili delle sezioni appena arrivate al 100% */
export async function refreshAndNotify(supplierId: number, origin: string) {
  const progress = await refreshProgress(supplierId);
  const s = await first<any>('SELECT id, name, sections, status FROM suppliers WHERE id = ?', supplierId);
  if (!s || s.status === 'da_invitare') return progress;
  const assigned = String(s.sections).split(',').filter(Boolean);
  const ready = await all<any>(
    `SELECT r.section_code, sec.label_it, sec.label_en FROM section_reviews r JOIN sections sec ON sec.code = r.section_code
     WHERE r.supplier_id = ? AND r.progress = 100 AND r.outcome IS NULL AND r.notified_at IS NULL`, supplierId);
  for (const r of ready.filter((x) => assigned.includes(x.section_code))) {
    // responsabili della sezione (o amministratori se non ce ne sono), ognuno nella sua lingua
    const groups = await internalRecipients(r.section_code);
    try {
      for (const [l, to] of groups) {
        await mailSectionReady(to, s.name, l === 'en' && r.label_en ? r.label_en : r.label_it, `${origin}/admin/fornitori/${supplierId}/risposte#sec-${r.section_code}`, origin, l);
      }
      await run('UPDATE section_reviews SET notified_at = ? WHERE supplier_id = ? AND section_code = ?', nowIso(), supplierId, r.section_code);
    } catch (e) { console.error('mail sezione', e); }
  }
  return progress;
}

/** Stato complessivo calcolato dalle valutazioni di tutte le sezioni assegnate */
async function recomputeFinal(supplierId: number, actor: string) {
  const ctx = await loadSupplierContext(supplierId);
  if (!ctx) return;
  const sections = [...new Set(ctx.items.map((i) => i.top.code))];
  const outcomes = sections.map((c) => ctx.reviews.get(c)?.outcome ?? null);
  const fin = finalStatus(outcomes);
  const cur = ctx.supplier.status as Status;
  if (fin && fin !== cur) await setStatus(supplierId, fin, actor, 'Esito calcolato dalle valutazioni delle sezioni');
  else if (!fin && cur === 'inviato') await setStatus(supplierId, 'in_revisione', actor);
}

export async function evaluateSection(supplierId: number, section: string, outcome: Outcome, note: string, actor: string) {
  await run(`UPDATE section_reviews SET outcome = ?, note = ?, reviewer = ?, reviewed_at = ? WHERE supplier_id = ? AND section_code = ?`,
    outcome, note || null, actor, nowIso(), supplierId, section);
  const s = await first<any>('SELECT status FROM suppliers WHERE id = ?', supplierId);
  await run('INSERT INTO status_history (supplier_id, from_status, to_status, note, actor) VALUES (?,?,?,?,?)',
    supplierId, s.status, s.status, `Sezione ${section}: ${OUTCOME_LABEL[outcome].it}${note ? `. ${note}` : ''}`, actor);
  await recomputeFinal(supplierId, actor);
}

/** Annulla la valutazione e riapre la sezione al fornitore, avvisandolo con la nota */
export async function reopenSection(supplierId: number, section: string, note: string, actor: string, origin: string) {
  await run(`UPDATE section_reviews SET outcome = NULL, note = NULL, reviewer = NULL, reviewed_at = NULL, notified_at = NULL
    WHERE supplier_id = ? AND section_code = ?`, supplierId, section);
  const s = await first<any>('SELECT id, name, lang, status FROM suppliers WHERE id = ?', supplierId);
  const label = (await first<any>('SELECT label_it, label_en FROM sections WHERE code = ?', section));
  const msg = `Sezione ${section} riaperta. ${note}`;
  if (['inviato', 'in_revisione', ...FINAL].includes(s.status)) await setStatus(supplierId, 'integrazione', actor, msg);
  else await run('INSERT INTO status_history (supplier_id, from_status, to_status, note, actor) VALUES (?,?,?,?,?)', supplierId, s.status, s.status, msg, actor);
  const lang = s.lang === 'en' ? 'en' : 'it';
  const secName = lang === 'en' && label?.label_en ? label.label_en : label?.label_it ?? section;
  await mailIntegration((await contactsOf(supplierId)).map((c) => c.email), s.name,
    `${lang === 'en' ? 'Section' : 'Sezione'} «${secName}»: ${note}`, lang, origin);
}
