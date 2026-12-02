import type { APIRoute } from 'astro';
import { cfg } from '../../../lib/config';
import { randomToken, sha256b64url } from '../../../lib/crypto';
import { isSecure } from '../../../lib/http';
import { safeNext } from '../../../lib/next';

// Accesso del personale Chromavis: OpenID Connect con PKCE su Entra ID
export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const c = cfg();
  if (!c.tenantId || !c.clientId) return redirect('/login?err=msconf');
  const state = randomToken(16), nonce = randomToken(16), verifier = randomToken(48);
  cookies.set('omf_oidc', JSON.stringify({ state, nonce, verifier, next: safeNext(url.searchParams.get('next'), '/admin') }), {
    httpOnly: true, secure: isSecure(url), sameSite: 'lax', path: '/auth/microsoft', maxAge: 600,
  });
  const p = new URLSearchParams({
    client_id: c.clientId, response_type: 'code', response_mode: 'query',
    redirect_uri: `${url.origin}/auth/microsoft/callback`, scope: 'openid profile email',
    state, nonce, code_challenge: await sha256b64url(verifier), code_challenge_method: 'S256', prompt: 'select_account',
  });
  return redirect(`https://login.microsoftonline.com/${c.tenantId}/oauth2/v2.0/authorize?${p}`);
};
