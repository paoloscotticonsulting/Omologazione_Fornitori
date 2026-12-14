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

/** Fornitore importato dalla vecchia gestione che non è stato invitato al nuovo questionario: nessuna azione richiesta */
export const isLegacyOnly = (s: { legacy_id?: number | null; snapshot_id?: number | null } | null | undefined) =>
  !!s && s.legacy_id != null && s.snapshot_id == null;

/** Flag "Abilita invio scadenze fornitori importati" (Rinnovi documenti) */
export const LEGACY_MAIL_KEY = 'legacy_mail_enabled';
export async function legacyMailEnabled() {
  return (await getSetting(LEGACY_MAIL_KEY, '0')) === '1';
}
/**
 * Condizione SQL (alias f): con il flag spento esclude i documenti della vecchia gestione.
 * Si usa per le mail di scadenza e per gli avvisi mostrati ai fornitori; le pagine interne li mostrano sempre.
 */
export async function legacyMailFilter() {
  return (await legacyMailEnabled()) ? '1 = 1' : `f.question_code NOT LIKE '${LEGACY_PREFIX}%'`;
}

export const legacyLabel = (t: LegacyType | null | undefined, code: string, lang: 'it' | 'en') =>
  t ? (lang === 'en' ? t.label_en : t.label_it) : code;
