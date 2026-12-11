#!/usr/bin/env python3
"""
Importazione della vecchia gestione omologazione (Oracle XXC_OMLG_FORNITORI) nel portale.

Legge le tre estrazioni Excel e produce:
  - import_vecchia_gestione.sql  da eseguire su D1 (dopo la migrazione 0006):
        npx wrangler d1 execute omologazione-fornitori --remote --file=import_vecchia_gestione.sql
  - import_eccezioni.json        tutte le eccezioni trovate, usate per il report al procurement

Uso:
  python3 scripts/import_vecchia_gestione.py Fornitori.xlsx Doc_scad.xlsx File.xlsx [cartella_output]

Regole concordate:
  - stato omologazione: O = Approvato, N = Non approvato, CR = Approvato con deroga
  - flag NDA = STATO_NDA 'O' oppure documento NDA (tipo 5 o 18) presente
  - righe Oracle con lo stesso codice fornitore (SEGMENT1) unite in un solo fornitore: dati anagrafici della riga con
    ID più basso, documenti di tutte le righe; per ogni tipo documento resta la scadenza più lontana
    (senza scadenza vince); note unite
  - e-mail: estratti i primi due indirizzi validi (il portale ne ammette due); un indirizzo già usato da un altro
    fornitore non viene assegnato
  - scadenza 31/12/2050 o vuota = senza scadenza
  - DURC: documento creato dalle righe OTHER (tipo 17) che citano DURC nella nota, con la scadenza di quella riga
  - righe senza ragione sociale e senza codice: scartate
L'SQL è ripetibile: fornitori, contatti e documenti già importati non vengono duplicati.
"""
import datetime as dt
import json
import os
import re
import sys
from collections import Counter, OrderedDict, defaultdict

import openpyxl

ACTOR = 'import vecchia gestione'
NO_EXPIRY = dt.date(2050, 12, 31)
STATUS = {'O': 'approvato', 'N': 'respinto', 'CR': 'approvato_deroga'}
STATUS_LABEL = {'approvato': 'Approvato', 'respinto': 'Non approvato', 'approvato_deroga': 'Approvato con deroga'}
NDA_TYPES = {5, 18}
OTHER_TYPE = 17
EMAIL_RE = re.compile(r'[A-Za-z0-9._%+\-\']+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}')


def load(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    rows = [r for r in ws.iter_rows(values_only=True) if any(v not in (None, '') for v in r)]
    head = [str(h).strip() for h in rows[0]]
    return [dict(zip(head, r)) for r in rows[1:]]


def col(row, *names):
    for n in names:
        for k in row:
            if k.upper() == n.upper():
                return row[k]
    raise KeyError(names)


def as_int(v):
    if v in (None, ''):
        return None
    return int(float(v))


def as_date(v):
    if v in (None, ''):
        return None
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    s = str(v).strip()
    for fmt in ('%d/%m/%Y', '%Y-%m-%d', '%d-%m-%Y', '%d/%m/%Y %H:%M:%S', '%Y-%m-%d %H:%M:%S'):
        try:
            return dt.datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    raise ValueError(f'data non riconosciuta: {v!r}')


def clean(v):
    if v is None:
        return None
    s = re.sub(r'\s+', ' ', str(v)).strip()
    return s or None


def q(v):
    """Letterale SQL"""
    if v is None:
        return 'NULL'
    if isinstance(v, (int, float)):
        return str(int(v))
    return "'" + str(v).replace("'", "''") + "'"


def expiry_key(d):
    """Ordinamento per la scadenza più lontana: senza scadenza (None) vince"""
    return dt.date.max if d is None else d


def main(f_path, d_path, b_path, out_dir):
    F, D, B = load(f_path), load(d_path), load(b_path)
    ex = defaultdict(list)          # eccezioni per il report
    today = dt.date.today()

    # ------------------------------------------------------------------ fornitori
    rows = []
    for r in F:
        rid = as_int(col(r, 'ID'))
        code = clean(col(r, 'SEGMENT1'))
        name = clean(col(r, 'NVL(BB.VENDOR_NAME,AA.VENDOR_NAME_TEMP)', 'VENDOR_NAME'))
        row = dict(id=rid, code=code, name=name, tipo=clean(col(r, 'TIPO_FORNITORE')), mail=clean(col(r, 'MAIL_FORNITORE')),
                   lang='en' if (clean(col(r, 'LANG')) or '').upper().startswith('EN') else 'it',
                   lang_raw=clean(col(r, 'LANG')), note=clean(col(r, 'NOTE')),
                   stato=(clean(col(r, 'STATO_OMOLOGAZIONE')) or '').upper(), nda=(clean(col(r, 'STATO_NDA')) or '').upper() == 'O')
        if not name and not code:
            ex['scartati'].append(dict(id=rid, mail=row['mail'], motivo='Riga senza ragione sociale e senza codice Oracle'))
            continue
        if not name:
            row['name'] = f'Fornitore {code}'
            ex['senza_nome'].append(dict(id=rid, code=code))
        if row['stato'] not in STATUS:
            ex['stato_sconosciuto'].append(dict(id=rid, name=row['name'], stato=row['stato']))
        rows.append(row)

    groups = OrderedDict()
    for r in sorted(rows, key=lambda x: x['id']):
        key = f"C:{r['code']}" if r['code'] else f"I:{r['id']}"
        groups.setdefault(key, []).append(r)

    suppliers = []
    for key, rs in groups.items():
        p = rs[0]
        s = dict(legacy_id=p['id'], ids=[r['id'] for r in rs], code=p['code'], name=p['name'], tipo=p['tipo'], lang=p['lang'],
                 stato_raw=p['stato'], status=STATUS.get(p['stato'], 'approvato'), nda_flag=any(r['nda'] for r in rs),
                 note=' | '.join(OrderedDict.fromkeys(r['note'] for r in rs if r['note'])) or None, mails_raw=[r['mail'] for r in rs])
        if len(rs) > 1:
            diff = {k: sorted({str(r[k]) for r in rs}) for k in ('name', 'tipo', 'lang_raw', 'stato') if len({r[k] for r in rs}) > 1}
            ex['uniti'].append(dict(code=p['code'], name=p['name'], ids=s['ids'], usati=dict(tipo=p['tipo'], lingua=p['lang_raw'], stato=p['stato']),
                                    differenze=diff, mail=[r['mail'] for r in rs], note=[r['note'] for r in rs if r['note']]))
        if not p['code']:
            ex['senza_codice'].append(dict(id=p['id'], name=p['name'], stato=p['stato']))
        if p['stato'] in ('N', 'CR'):
            ex['stati_particolari'].append(dict(id=p['id'], name=p['name'], stato=p['stato'], portale=STATUS_LABEL[STATUS[p['stato']]]))
        suppliers.append(s)

    # e-mail: primi due indirizzi validi, mai lo stesso indirizzo su due fornitori
    taken = {}
    for s in suppliers:
        found = []
        for m in s['mails_raw']:
            for e in EMAIL_RE.findall(m or ''):
                e = e.strip().strip('.').lower()
                if e not in found:
                    found.append(e)
        raw_join = ' / '.join(OrderedDict.fromkeys(m for m in s['mails_raw'] if m))
        free = []
        for e in found:
            if e in taken:
                ex['mail_condivise'].append(dict(mail=e, tenuto=taken[e], escluso=dict(id=s['legacy_id'], name=s['name'])))
            else:
                free.append(e)
        s['emails'] = free[:2]
        for e in s['emails']:
            taken[e] = dict(id=s['legacy_id'], name=s['name'])
        plain = all((m or '').strip().lower() in found and len(EMAIL_RE.findall(m or '')) == 1 for m in s['mails_raw'] if m)
        if len(found) > 1 or not plain:
            ex['mail_multiple'].append(dict(id=s['legacy_id'], name=s['name'], originale=raw_join, usate=s['emails'],
                                            scartate=[e for e in found if e not in s['emails']]))
        if not s['emails']:
            ex['senza_accesso'].append(dict(id=s['legacy_id'], name=s['name'], originale=raw_join))

    by_legacy = {i: s for s in suppliers for i in s['ids']}

    # ------------------------------------------------------------------ documenti
    type_names = {}
    docs_by_sup = defaultdict(lambda: defaultdict(list))
    durc_by_sup = defaultdict(list)
    for r in D:
        did, sid, typ = as_int(col(r, 'ID')), as_int(col(r, 'ID_FORNITORE_OF')), as_int(col(r, 'TYPE'))
        raw_exp = as_date(col(r, 'DTA_SCADENZA'))
        note = clean(col(r, 'NOTE'))
        created = as_date(col(r, 'CREATION_DATE'))
        type_names[typ] = clean(col(r, 'NOME_DOCUMENTO'))
        s = by_legacy.get(sid)
        if not s:
            ex['doc_orfani'].append(dict(id=did, id_fornitore=sid, tipo=type_names[typ]))
            continue
        exp = None if raw_exp in (None, NO_EXPIRY) else raw_exp
        d = dict(id=did, legacy_id=sid, type=typ, exp=exp, raw_exp=raw_exp, note=note, created=created)
        if raw_exp is None:
            ex['doc_senza_data'].append(dict(supplier=s['name'], id=s['legacy_id'], tipo=type_names[typ], note=note))
        docs_by_sup[s['legacy_id']][typ].append(d)
        if typ == OTHER_TYPE and note and 'DURC' in note.upper():
            durc_by_sup[s['legacy_id']].append(d)

    files_sql, n_docs = [], Counter()
    for s in suppliers:
        sup = s['legacy_id']
        chosen = []
        for typ, ds in sorted(docs_by_sup[sup].items()):
            best = max(ds, key=lambda d: (expiry_key(d['exp']), d['id']))
            notes = ' | '.join(OrderedDict.fromkeys(d['note'] for d in ds if d['note'])) or None
            if len(ds) > 1:
                ex['doc_uniti'].append(dict(supplier=s['name'], id=sup, tipo=type_names[typ], righe=len(ds),
                                            scadenze=[d['exp'].isoformat() if d['exp'] else None for d in ds],
                                            tenuta=best['exp'].isoformat() if best['exp'] else None))
            chosen.append((f'VG-{typ:02d}', f"D{best['id']}", best, notes))
        if durc_by_sup[sup]:
            ds = durc_by_sup[sup]
            best = max(ds, key=lambda d: (expiry_key(d['exp']), d['id']))
            chosen.append(('VG-DURC', f"DURC{best['id']}", best, best['note']))
            ex['durc'].append(dict(supplier=s['name'], id=sup, scadenza=best['exp'].isoformat() if best['exp'] else None,
                                   scadenza_oracle=best['raw_exp'].isoformat() if best['raw_exp'] else None, note=best['note']))
        s['nda_doc'] = any(c[0] in ('VG-05', 'VG-18') for c in chosen)
        for code, key, d, notes in chosen:
            n_docs[code] += 1
            if d['exp'] and d['exp'] < today:
                ex['scaduti'].append(dict(supplier=s['name'], id=sup, codice=code,
                                          tipo='DURC' if code == 'VG-DURC' else type_names[int(code[3:])], scadenza=d['exp'].isoformat()))
            files_sql.append(
                f"INSERT OR IGNORE INTO files (supplier_id, question_code, name, expiry_date, uploaded_by, uploaded_at, legacy_note, legacy_key) "
                f"SELECT id, {q(code)}, 'Archivio gestione precedente', {q(d['exp'].isoformat() if d['exp'] else None)}, {q(ACTOR)}, "
                f"{q((d['created'] or today).isoformat() + ' 00:00:00')}, {q(notes)}, {q(key)} FROM suppliers WHERE legacy_id = {sup};")

    for s in suppliers:
        s['nda'] = s['nda_flag'] or s['nda_doc']
        if s['nda_flag'] and not s['nda_doc']:
            ex['nda_flag_senza_doc'].append(dict(id=s['legacy_id'], name=s['name']))
        if s['nda_doc'] and not s['nda_flag']:
            ex['nda_doc_senza_flag'].append(dict(id=s['legacy_id'], name=s['name']))
        if not docs_by_sup[s['legacy_id']]:
            ex['senza_documenti'].append(dict(id=s['legacy_id'], name=s['name']))

    # ------------------------------------------------------------------ file (blob)
    files_per_sup = Counter()
    for r in B:
        sid = as_int(col(r, 'ID_FORNITORE_OF'))
        name = clean(col(r, 'FILENAME'))
        s = by_legacy.get(sid)
        if not s:
            ex['file_orfani'].append(dict(id=as_int(col(r, 'ID')), id_fornitore=sid, file=name))
            continue
        files_per_sup[s['legacy_id']] += 1
        if 'DURC' in (name or '').upper():
            ex['file_durc'].append(dict(supplier=s['name'], id=sid, file=name, durc_da_note=bool(durc_by_sup[s['legacy_id']])))
    for s in suppliers:
        if not files_per_sup[s['legacy_id']]:
            ex['senza_file'].append(dict(id=s['legacy_id'], name=s['name']))

    # ------------------------------------------------------------------ SQL
    out = [
        '-- Importazione vecchia gestione omologazione (Oracle) — generato da scripts/import_vecchia_gestione.py',
        f'-- {dt.datetime.now():%d/%m/%Y %H:%M}: {len(suppliers)} fornitori, {sum(n_docs.values())} documenti',
        '-- Richiede la migrazione 0006_vecchia_gestione. Ripetibile: le righe già importate vengono saltate.',
        '',
    ]
    for t in sorted({s['tipo'] for s in suppliers if s['tipo']}):
        out.append(f"INSERT INTO supplier_types (label, tags, sort) SELECT {q(t)}, '', 999 WHERE NOT EXISTS (SELECT 1 FROM supplier_types WHERE label = {q(t)} COLLATE NOCASE);")
    out.append('')
    for s in suppliers:
        lid = s['legacy_id']
        out.append(
            'INSERT OR IGNORE INTO suppliers (name, lang, type_id, coded, oracle_code, sections, status, progress, notes, created_by, legacy_id, nda) VALUES ('
            f"{q(s['name'])}, {q(s['lang'])}, (SELECT id FROM supplier_types WHERE label = {q(s['tipo'])} COLLATE NOCASE LIMIT 1), "
            f"{1 if s['code'] else 0}, {q(s['code'])}, '', {q(s['status'])}, 0, {q(s['note'])}, {q(ACTOR)}, {lid}, {1 if s['nda'] else 0});")
        for i in s['ids']:
            out.append(f'INSERT OR IGNORE INTO legacy_map (legacy_id, supplier_id) SELECT {i}, id FROM suppliers WHERE legacy_id = {lid};')
        for pos, e in enumerate(s['emails'], 1):
            out.append(f'INSERT OR IGNORE INTO supplier_contacts (supplier_id, email, position) SELECT id, {q(e)}, {pos} FROM suppliers WHERE legacy_id = {lid};')
        hist = f"Importato dalla gestione precedente in Oracle (ID {', '.join(map(str, s['ids']))}). Stato omologazione Oracle: {s['stato_raw'] or '—'}."
        out.append(
            f"INSERT INTO status_history (supplier_id, from_status, to_status, note, actor) SELECT id, NULL, status, {q(hist)}, {q(ACTOR)} "
            f"FROM suppliers WHERE legacy_id = {lid} AND NOT EXISTS (SELECT 1 FROM status_history h WHERE h.supplier_id = suppliers.id AND h.actor = {q(ACTOR)});")
    out.append('')
    out.extend(files_sql)
    out.append('')

    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'import_vecchia_gestione.sql'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(out) + '\n')
    summary = dict(
        righe_fornitori=len(F), fornitori=len(suppliers), righe_documenti=len(D), documenti=sum(n_docs.values()),
        documenti_per_tipo={k: n_docs[k] for k in sorted(n_docs)}, tipi=type_names, righe_file=len(B),
        stati=Counter(s['status'] for s in suppliers), nda=sum(1 for s in suppliers if s['nda']),
        con_accesso=sum(1 for s in suppliers if s['emails']), codificati=sum(1 for s in suppliers if s['code']),
        lingua=Counter(s['lang'] for s in suppliers),
        tipologie=Counter(s['tipo'] for s in suppliers),
    )
    with open(os.path.join(out_dir, 'import_eccezioni.json'), 'w', encoding='utf-8') as fh:
        json.dump(dict(riepilogo=summary, eccezioni=ex, fornitori=[{k: v for k, v in s.items() if k != 'mails_raw'} for s in suppliers]),
                  fh, ensure_ascii=False, indent=1, default=str)
    print(json.dumps(summary, ensure_ascii=False, default=str, indent=1))
    print({k: len(v) for k, v in ex.items()})


if __name__ == '__main__':
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else '.')
