import { all, first, run } from './db';

/**
 * Gestione precedente: fornitori e documenti importati dalla vecchia omologazione in Oracle.
 * I documenti stanno nella tabella files con question_code "VG-xx" (vedi legacy_doc_types): così scadenze, rinnovi,
 * verifica e storico funzionano come per i documenti del portale. I file originali (spesso zip) sono in legacy_files.
 */
export const LEGACY_PREFIX = 'VG-';
export const LEGACY_SECTION = 'VG';
/** Sottocartella SharePoint della cartella fornitore */
export const LEGACY_FOLDER = 'Gestione precedente';

export const isLegacyCode = (code: string | null | undefined) => !!code && code.startsWith(LEGACY_PREFIX);

export interface LegacyType { code: string; label_it: string; label_en: string; section_code: string | null; mail_group: string | null; sort: number }

export async function legacyTypes(): Promise<Map<string, LegacyType>> {
  const rows = await all<LegacyType>('SELECT code, label_it, label_en, section_code, mail_group, sort FROM legacy_doc_types ORDER BY sort');
  return new Map(rows.map((r) => [r.code, r]));
}

export async function legacyType(code: string) {
  return first<LegacyType>('SELECT code, label_it, label_en, section_code, mail_group, sort FROM legacy_doc_types WHERE code = ?', code);
}

// ------------------------------------------------------------------ impostazioni

export async function getSetting(key: string, def = '') {
  return (await first<{ value: string }>('SELECT value FROM settings WHERE key = ?', key))?.value ?? def;
}
export async function setSetting(key: string, value: string) {
  await run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}

/** Gruppi di avviso della vecchia gestione (NDA, DURC) con lo stato del flag in admin */
export async function legacyMailGroups() {
  const groups = await all<{ mail_group: string; labels: string }>(
    `SELECT mail_group, GROUP_CONCAT(label_it, ', ') AS labels FROM legacy_doc_types WHERE mail_group IS NOT NULL GROUP BY mail_group ORDER BY MIN(sort)`);
  const out: { group: string; labels: string; enabled: boolean }[] = [];
  for (const g of groups) out.push({ group: g.mail_group, labels: g.labels, enabled: (await getSetting(`legacy_mail_${g.mail_group}`, '0')) === '1' });
  return out;
}

/** Codici documento della vecchia gestione per cui l'invio degli avvisi è attivo */
export async function enabledLegacyCodes(): Promise<string[]> {
  const on = (await legacyMailGroups()).filter((g) => g.enabled).map((g) => g.group);
  if (!on.length) return [];
  return (await all<{ code: string }>(`SELECT code FROM legacy_doc_types WHERE mail_group IN (${on.map(() => '?').join(',')})`, ...on)).map((r) => r.code);
}

/**
 * Condizione SQL (alias f): esclude i documenti della vecchia gestione il cui avviso non è attivo.
 * I codici sono letti dalla tabella legacy_doc_types (valori fissi), quindi è sicuro inserirli nel testo SQL.
 */
export async function legacyActiveFilter() {
  const codes = await enabledLegacyCodes();
  const list = codes.map((c) => `'${c.replace(/'/g, "''")}'`).join(',');
  return codes.length
    ? `(f.question_code NOT LIKE '${LEGACY_PREFIX}%' OR f.question_code IN (${list}))`
    : `f.question_code NOT LIKE '${LEGACY_PREFIX}%'`;
}

export const legacyLabel = (t: LegacyType | null | undefined, code: string, lang: 'it' | 'en') =>
  t ? (lang === 'en' ? t.label_en : t.label_it) : code;
