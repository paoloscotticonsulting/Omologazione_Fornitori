import type { APIRoute } from 'astro';
import { findSupplierContact, isEmail, issueOtp, normalizeEmail } from '../../../lib/auth';
import { cfg } from '../../../lib/config';
import { json } from '../../../lib/http';
import { mailOtp } from '../../../lib/mail';

export const POST: APIRoute = async ({ request, url, locals }) => {
  const body = await request.json().catch(() => ({}));
  const email = normalizeEmail(body.email);
  if (!isEmail(email)) return json({ error: 'email' }, 400);
  try {
    // Solo i fornitori presenti in elenco e già invitati ricevono il codice
    const contact = await findSupplierContact(email);
    if (!contact) return json({ error: 'unauthorized' }, 403);
    const code = await issueOtp(email);
    if (!code) return json({ error: 'rate' }, 429);
    await mailOtp(email, code, cfg().otpTtlMin, contact.lang === 'en' ? 'en' : locals.lang, url.origin);
    return json({ ok: true });
  } catch (e) {
    console.error('otp-request', e);
    return json({ error: 'generic' }, 500);
  }
};
