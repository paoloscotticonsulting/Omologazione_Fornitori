import type { APIRoute } from 'astro';
import { createSession, normalizeEmail, setSessionCookie, touchLogin } from '../../../lib/auth';
import { cfg } from '../../../lib/config';
import { first } from '../../../lib/db';
import { isSecure } from '../../../lib/http';

function decodeJwt(token: string): any {
  const part = token.split('.')[1] ?? '';
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))));
}

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const c = cfg();
  const saved = (() => { try { return JSON.parse(cookies.get('omf_oidc')?.value ?? ''); } catch { return null; } })();
  cookies.delete('omf_oidc', { path: '/auth/microsoft' });
  const code = url.searchParams.get('code');
  if (!saved || !code || url.searchParams.get('state') !== saved.state) return redirect('/login?err=ms');

  // Il token arriva direttamente dall'endpoint Microsoft via TLS con client secret:
  // le verifiche su audience, tenant, nonce e scadenza sono sufficienti (OIDC Core 3.1.3.7)
  const r = await fetch(`https://login.microsoftonline.com/${c.tenantId}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: c.clientId, client_secret: c.clientSecret, grant_type: 'authorization_code', code,
      redirect_uri: `${url.origin}/auth/microsoft/callback`, code_verifier: saved.verifier,
    }),
  });
  if (!r.ok) { console.error('ms token', r.status, await r.text()); return redirect('/login?err=ms'); }
  const tok: any = await r.json();
  const claims = decodeJwt(tok.id_token);
  if (claims.aud !== c.clientId || claims.tid !== c.tenantId || claims.nonce !== saved.nonce || claims.exp * 1000 < Date.now()) {
    return redirect('/login?err=ms');
  }
  const email = normalizeEmail(claims.preferred_username || claims.email || claims.upn);
  const user = await first<any>('SELECT id, name FROM users WHERE email = ? AND active = 1', email);
  if (!user) return redirect('/login?err=ms');
  const s = await createSession('user', user.id, email);
  setSessionCookie(cookies, s.token, s.expires, isSecure(url));
  await touchLogin('user', user.id);
  return redirect('/admin');
};
