import { defineMiddleware } from 'astro:middleware';
import { SESSION_COOKIE, loadSession } from './lib/auth';
import { uiLang } from './lib/i18n';

const PUBLIC = [/^\/login\/?$/, /^\/legal\//, /^\/auth\//, /^\/api\/auth\//, /^\/api\/import\//, /^\/_astro\//, /^\/docs\//];

export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname;
  ctx.locals.lang = uiLang(ctx.cookies);

  const isStatic = /\.(png|svg|ico|css|js|woff2?|pdf)$/.test(path);
  if (!isStatic) ctx.locals.auth = await loadSession(ctx.cookies.get(SESSION_COOKIE)?.value);
  const auth = ctx.locals.auth;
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

  const res = await next();
  if (!isStatic) {
    res.headers.set('X-Frame-Options', 'DENY');
    res.headers.set('X-Content-Type-Options', 'nosniff');
    res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (!res.headers.has('Cache-Control')) res.headers.set('Cache-Control', 'no-store');
  }
  return res;
});
