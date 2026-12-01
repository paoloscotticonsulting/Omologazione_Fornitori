import { all, first } from './db';
import { isEmail, normalizeEmail } from './auth';
import { str } from './admin';

export async function formRefs() {
  const types = await all<any>('SELECT * FROM supplier_types ORDER BY active DESC, sort, label');
  const sections = await all<any>('SELECT code, label_it FROM sections WHERE parent_code IS NULL AND active = 1 ORDER BY sort');
  return { types, sections };
}

/** Legge e valida il form anagrafica. excludeSupplierId: per il controllo di unicità delle e-mail */
export async function parseSupplierForm(fd: FormData, excludeSupplierId: number | null) {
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

  if (!name) errors.push('Inserisci la ragione sociale.');
  if (!isEmail(email1)) errors.push('Inserisci un’e-mail di accesso valida.');
  if (email2 && !isEmail(email2)) errors.push('La seconda e-mail non è valida.');
  if (email2 && email2 === email1) errors.push('Le due e-mail di accesso devono essere diverse.');
  const types = await all<any>('SELECT id FROM supplier_types WHERE active = 1');
  if (types.length && !typeId) errors.push('Seleziona la tipologia del fornitore.');
  if (coded && !oracle) errors.push('Per un fornitore codificato il codice Oracle è obbligatorio.');
  if (!sections.length) errors.push('Seleziona almeno una sezione del questionario.');
  for (const e of [email1, email2].filter(Boolean)) {
    const dup = await first<any>(
      `SELECT s.name FROM supplier_contacts c JOIN suppliers s ON s.id = c.supplier_id WHERE c.email = ? AND c.supplier_id <> ?`,
      e, excludeSupplierId ?? -1);
    if (dup) errors.push(`L’e-mail ${e} è già associata al fornitore «${dup.name}».`);
  }
  const values = { name, lang, type_id: typeId, coded, oracle_code: coded ? oracle : (oracle || null), sections: sections.join(','), notes };
  return { errors, values, emails: [email1, email2].filter(Boolean) };
}
