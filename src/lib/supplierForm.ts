import { all, first } from './db';
import { isEmail, normalizeEmail } from './auth';
import { str } from './admin';
import { bi, type Lang } from './i18n';

export async function formRefs() {
  const types = await all<any>('SELECT * FROM supplier_types ORDER BY active DESC, sort, label');
  const sections = await all<any>('SELECT code, label_it, label_en FROM sections WHERE parent_code IS NULL AND active = 1 ORDER BY sort');
  return { types, sections };
}

/** Legge e valida il form anagrafica. excludeSupplierId: per il controllo di unicità delle e-mail */
export async function parseSupplierForm(fd: FormData, excludeSupplierId: number | null, uiLang: Lang = 'it') {
  const tr = bi(uiLang);
  const errors: string[] = [];
  const name = str(fd, 'name', 200);
  const email1 = normalizeEmail(fd.get('email1'));
  const email2 = normalizeEmail(fd.get('email2'));
  const lang = fd.get('lang') === 'en' ? 'en' : 'it';
  const typeId = Number(fd.get('type_id')) || null;
  const coded = fd.get('coded') === '1' ? 1 : 0;
  const oracle = str(fd, 'oracle_code', 30);
  const sections = fd.getAll('sections').map(String).filter((s) => /^[A-Z0-9-]+$/.test(s));
  const notes = str(fd, 'notes', 4000);

  if (!name) errors.push(tr('Inserisci la ragione sociale.', 'Enter the company name.'));
  if (!isEmail(email1)) errors.push(tr('Inserisci un’e-mail di accesso valida.', 'Enter a valid access e-mail.'));
  if (email2 && !isEmail(email2)) errors.push(tr('La seconda e-mail non è valida.', 'The second e-mail is not valid.'));
  if (email2 && email2 === email1) errors.push(tr('Le due e-mail di accesso devono essere diverse.', 'The two access e-mails must be different.'));
  const types = await all<any>('SELECT id FROM supplier_types WHERE active = 1');
  if (types.length && !typeId) errors.push(tr('Seleziona la tipologia del fornitore.', 'Select the supplier type.'));
  if (coded && !oracle) errors.push(tr('Per un fornitore codificato il codice Oracle è obbligatorio.', 'The Oracle code is mandatory for a coded supplier.'));
  if (!sections.length) errors.push(tr('Seleziona almeno una sezione del questionario.', 'Select at least one questionnaire section.'));
  for (const e of [email1, email2].filter(Boolean)) {
    const dup = await first<any>(
      `SELECT s.name FROM supplier_contacts c JOIN suppliers s ON s.id = c.supplier_id WHERE c.email = ? AND c.supplier_id <> ?`,
      e, excludeSupplierId ?? -1);
    if (dup) errors.push(tr(`L’e-mail ${e} è già associata al fornitore «${dup.name}».`, `The e-mail ${e} is already linked to supplier «${dup.name}».`));
  }
  const values = { name, lang, type_id: typeId, coded, oracle_code: coded ? oracle : (oracle || null), sections: sections.join(','), notes };
  return { errors, values, emails: [email1, email2].filter(Boolean) };
}
