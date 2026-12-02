import type { APIRoute } from 'astro';
import { createSession, findSupplierContact, normalizeEmail, setSessionCookie, touchLogin, verifyOtp } from '../../../lib/auth';
import { isSecure, json } from '../../../lib/http';
import { safeNext } from '../../../lib/next';

export const POST: APIRoute = async ({ request, cookies, url }) => {
  const body = await request.json().catch(() => ({}));
  const email = normalizeEmail(body.email);
  const code = String(body.code ?? '').replace(/\D/g, '');
  const res = await verifyOtp(email, code);
  if (res !== 'ok') return json({ error: res === 'invalid' ? 'code' : res }, 400);
  const contact = await findSupplierContact(email);
  if (!contact) return json({ error: 'expired' }, 400);
  const s = await createSession('supplier', contact.id, email);
  setSessionCookie(cookies, s.token, s.expires, isSecure(url));
  await touchLogin('supplier', contact.id);
  return json({ ok: true, redirect: safeNext(body.next, '/fornitore') ?? '/fornitore' });
};
