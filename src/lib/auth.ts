import type { AstroCookies } from 'astro';
import { cfg } from './config';
import { all, first, run, nowIso } from './db';
import { randomDigits, randomToken, sha256, safeEqual } from './crypto';

export const SESSION_COOKIE = 'omf_session';

export type AuthContext =
  | { kind: 'user'; userId: number; email: string; name: string | null; isAdmin: boolean; lang: 'it' | 'en' }
  | { kind: 'supplier'; contactId: number; supplierId: number; email: string };

export async function createSession(kind: 'user' | 'supplier', subjectId: number, email: string) {
  const token = randomToken(32);
  const now = Date.now();
  const expires = now + cfg().sessionHours * 3600_000;
  await run(
    'INSERT INTO sessions (token_hash, kind, subject_id, email, expires_at, created_at) VALUES (?,?,?,?,?,?)',
    await sha256(token), kind, subjectId, email.toLowerCase(), expires, now,
  );
  // pulizia opportunistica
  await run('DELETE FROM sessions WHERE expires_at < ?', now);
  return { token, expires };
}

export function setSessionCookie(cookies: AstroCookies, token: string, expires: number, secure: boolean) {
  cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, secure, sameSite: 'lax', path: '/', expires: new Date(expires),
  });
}

export async function loadSession(token: string | undefined): Promise<AuthContext | undefined> {
  if (!token || token.length > 100) return;
  const s = await first<any>('SELECT * FROM sessions WHERE token_hash = ?', await sha256(token));
  if (!s || s.expires_at < Date.now()) return;
  if (s.kind === 'user') {
    const u = await first<any>('SELECT id, email, name, is_admin, lang FROM users WHERE id = ? AND active = 1', s.subject_id);
    if (!u) return;
    return { kind: 'user', userId: u.id, email: u.email, name: u.name, isAdmin: !!u.is_admin, lang: u.lang === 'en' ? 'en' : 'it' };
  }
  const c = await first<any>(
    `SELECT c.id, c.email, c.supplier_id FROM supplier_contacts c JOIN suppliers s ON s.id = c.supplier_id
     WHERE c.id = ? AND s.status <> 'da_invitare'`, s.subject_id);
  if (!c) return;
  return { kind: 'supplier', contactId: c.id, supplierId: c.supplier_id, email: c.email };
}

export async function destroySession(token: string | undefined) {
  if (token) await run('DELETE FROM sessions WHERE token_hash = ?', await sha256(token));
}

// ------------------------------------------------------------------ OTP

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalizeEmail = (e: unknown) => String(e ?? '').trim().toLowerCase();
export const isEmail = (e: string) => e.length <= 254 && EMAIL_RE.test(e);

/** Fornitore abilitato all'accesso: contatto esistente e invito già inviato */
export async function findSupplierContact(email: string) {
  return first<any>(
    `SELECT c.id, c.email, c.supplier_id, s.lang, s.name FROM supplier_contacts c
     JOIN suppliers s ON s.id = c.supplier_id WHERE c.email = ? AND s.status <> 'da_invitare'`, email);
}

/** Genera un OTP. Restituisce null se l'utente ha già richiesto troppi codici di recente. */
export async function issueOtp(email: string): Promise<string | null> {
  const now = Date.now();
  const recent = await first<{ n: number }>(
    'SELECT COUNT(*) AS n FROM otp_codes WHERE email = ? AND created_at > ?', email, now - 15 * 60_000);
  if ((recent?.n ?? 0) >= 3) return null;
  const code = randomDigits(6);
  const salt = randomToken(12);
  // un solo codice valido alla volta
  await run('UPDATE otp_codes SET used = 1 WHERE email = ? AND used = 0', email);
  await run(
    'INSERT INTO otp_codes (email, code_hash, salt, expires_at, created_at) VALUES (?,?,?,?,?)',
    email, await sha256(`${salt}:${code}`), salt, now + cfg().otpTtlMin * 60_000, now,
  );
  await run('DELETE FROM otp_codes WHERE created_at < ?', now - 7 * 86400_000);
  return code;
}

export type OtpResult = 'ok' | 'invalid' | 'expired' | 'locked';

export async function verifyOtp(email: string, code: string): Promise<OtpResult> {
  const row = await first<any>(
    'SELECT * FROM otp_codes WHERE email = ? AND used = 0 ORDER BY created_at DESC LIMIT 1', email);
  if (!row) return 'expired';
  if (row.expires_at < Date.now()) return 'expired';
  if (row.attempts >= cfg().otpMaxAttempts) return 'locked';
  const ok = /^\d{6}$/.test(code) && safeEqual(await sha256(`${row.salt}:${code}`), row.code_hash);
  if (!ok) {
    await run('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', row.id);
    return row.attempts + 1 >= cfg().otpMaxAttempts ? 'locked' : 'invalid';
  }
  await run('UPDATE otp_codes SET used = 1 WHERE id = ?', row.id);
  return 'ok';
}

export async function touchLogin(kind: 'user' | 'supplier', id: number) {
  await run(`UPDATE ${kind === 'user' ? 'users' : 'supplier_contacts'} SET last_login = ? WHERE id = ?`, nowIso(), id);
}

export async function adminCount() {
  return (await all('SELECT id FROM users WHERE is_admin = 1 AND active = 1')).length;
}
