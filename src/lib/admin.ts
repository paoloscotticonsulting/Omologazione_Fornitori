import type { AstroGlobal } from 'astro';

export function requireUser(Astro: AstroGlobal) {
  const a = Astro.locals.auth;
  if (a?.kind !== 'user') throw Astro.redirect('/login');
  return a;
}

/** Restituisce l'utente admin oppure null (la pagina deve fare redirect) */
export function adminOrNull(Astro: AstroGlobal) {
  const a = Astro.locals.auth;
  return a?.kind === 'user' && a.isAdmin ? a : null;
}

export const str = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? '').trim().slice(0, max);
export const fmtDate = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
export const fmtDateTime = (s: string | null | undefined) => (s ? `${fmtDate(s)} ${s.slice(11, 16)}` : '');
