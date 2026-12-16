import { defineMiddleware } from 'astro:middleware';
import { SESSION_COOKIE, loadSession } from './lib/auth';
import { LANG_COOKIE, uiLang } from './lib/i18n';
import { run } from './lib/db';

const PUBLIC = [/^\/login\/?$/, /^\/legal\//, /^\/auth\//, /^\/api\/auth\//, /^\/api\/import\//, /^\/_astro\//, /^\/docs\//];

/**
 * Header di sicurezza su tutte le risposte (anche redirect ed errori).
 * CSP rigorosa: nessuno script o stile inline; script e CSS solo dal portale (bundle Astro in /_astro e /theme.js).
 * I blocchi <script type="application/json"> sono dati, non vengono eseguiti.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

function secure(res: Response, isStatic: boolean) {
  let out = res;
  try { out.headers.set('X-Content-Type-Options', 'nosniff'); } catch { out = new Response(res.body, res); } // header immutabili (redirect)
  const h = out.headers;
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  h.set('X-Content-Type-Options', 'nosniff');
  if (!isStatic) {
    h.set('Content-Security-Policy', CSP);
    h.set('X-Frame-Options', 'DENY');
    h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    h.set('Cross-Origin-Opener-Policy', 'same-origin');
    if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
  }
  return out;
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const isStatic = /\.(png|svg|ico|css|js|woff2?|pdf)$/.test(ctx.url.pathname);
  return secure((await handle(ctx, next)) as Response, isStatic);
});

const handle: Parameters<typeof defineMiddleware>[0] = async (ctx, next) => {
  const path = ctx.url.pathname;
  ctx.locals.lang = uiLang(ctx.cookies);

  const isStatic = /\.(png|svg|ico|css|js|woff2?|pdf)$/.test(path);
  if (!isStatic) ctx.locals.auth = await loadSession(ctx.cookies.get(SESSION_COOKIE)?.value);
  const auth = ctx.locals.auth;
  // personale Chromavis: la lingua scelta con le bandiere viene ricordata sull'utente (serve anche per le mail interne)
  if (auth?.kind === 'user') {
    const chosen = ctx.cookies.get(LANG_COOKIE)?.value;
    if (chosen === 'it' || chosen === 'en') {
      if (chosen !== auth.lang) { await run('UPDATE users SET lang = ? WHERE id = ?', chosen, auth.userId); auth.lang = chosen; }
    } else ctx.locals.lang = auth.lang;
  }
  const isApi = path.startsWith('/api/');
  const deny = (status: number) =>
    isApi ? new Response(JSON.stringify({ error: status === 401 ? 'unauthenticated' : 'forbidden' }), { status, headers: { 'Content-Type': 'application/json' } })
      : ctx.redirect(ctx.request.method === 'GET' && path !== '/' ? `/login?next=${encodeURIComponent(path + ctx.url.search)}` : '/login');

  if (!isStatic && !PUBLIC.some((r) => r.test(path))) {
    if (path.startsWith('/admin') || path.startsWith('/api/admin')) {
      if (auth?.kind !== 'user') return deny(auth ? 403 : 401);
    } else if (path.startsWith('/fornitore') || path.startsWith('/api/fornitore')) {
      if (auth?.kind !== 'supplier') return deny(auth ? 403 : 401);
    } else if (path.startsWith('/api/')) {
      if (!auth) return deny(401);
    }
  }

  return next();
};
