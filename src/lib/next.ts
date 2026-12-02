/** Pagina a cui tornare dopo il login: solo percorsi interni dell'area indicata */
export function safeNext(raw: unknown, area: '/fornitore' | '/admin'): string | null {
  const s = String(raw ?? '');
  if (!s.startsWith(area) || s.startsWith('//') || s.includes('\\') || s.length > 300) return null;
  return s;
}
