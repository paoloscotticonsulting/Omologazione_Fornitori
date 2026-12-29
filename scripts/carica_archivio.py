#!/usr/bin/env python3
"""
Carica su SharePoint (tramite il portale) i file della vecchia gestione estratti da Oracle (XXC_DOC_X_FORNITORE_OF).

Nomi dei file nella cartella: ID_FORNITORE_OF + "@" + nome originale (il nome caricato è quello dopo la prima @):
    archivio/
      124@ALSCO.zip
      124@ALSCO 2.zip
      1365@A2A.pdf
In alternativa, una sottocartella per fornitore chiamata con ID_FORNITORE_OF (archivio/124/ALSCO.zip).
Ogni file finisce nella cartella SharePoint del fornitore, sottocartella "Gestione precedente", ed è visibile
nel portale (scheda fornitore e pagina Documenti del fornitore).

Requisiti: Python 3.8+ (nessuna libreria aggiuntiva); nel Worker il secret IMPORT_TOKEN (almeno 24 caratteri).
Uso:
    python carica_archivio.py --url https://chromavis-suppliers.com --token XXXX --dir C:\\archivio
    opzioni: --prova (elenca soltanto, non carica)
Risultato: carica_archivio_esito.csv nella cartella corrente. Si può rilanciare: i file già caricati vengono saltati.
"""
import argparse
import csv
import json
import mimetypes
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

MAX_MB = 95   # limite di Cloudflare per una richiesta: 100 MB


def call(method, url, token, data=None, mime=None, timeout=600):
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Authorization', f'Bearer {token}')
    # Cloudflare blocca lo User-Agent predefinito di Python (errore 1010)
    req.add_header('User-Agent', 'Chromavis-carica-archivio/1.0')
    req.add_header('Accept', 'application/json')
    if mime:
        req.add_header('Content-Type', mime)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode('utf-8') or '{}')
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8', 'replace')
        try:
            return e.code, json.loads(body or '{}')
        except ValueError:
            import re
            title = re.search(r'<title>(.*?)</title>', body, re.S | re.I)
            return e.code, {'error': f"{e.reason}: {(title.group(1).strip() if title else body[:200]).strip()}"}


def main():
    ap = argparse.ArgumentParser(description='Caricamento archivio vecchia gestione nel portale')
    ap.add_argument('--url', required=True, help='indirizzo del portale')
    ap.add_argument('--token', required=True, help='valore del secret IMPORT_TOKEN')
    ap.add_argument('--dir', required=True, help='cartella con i file ID_FORNITORE_OF@nome_file')
    ap.add_argument('--prova', action='store_true', help='non carica, elenca soltanto')
    a = ap.parse_args()
    api = a.url.rstrip('/') + '/api/import/archivio'

    if not a.prova:
        st, js = call('GET', api, a.token)
        if st != 200:
            sys.exit(f'Portale non raggiungibile o token errato ({st}): {js}')
        print(f"Collegato al portale: {js.get('fornitori_importati')} ID della vecchia gestione importati")

    jobs = []
    for sub in sorted(os.listdir(a.dir), key=lambda x: (not x.isdigit(), int(x) if x.isdigit() else 0, x)):
        path = os.path.join(a.dir, sub)
        if os.path.isfile(path):
            # file "ID@nome originale"
            lid, sep, name = sub.partition('@')
            if sep and lid.strip().isdigit() and name:
                jobs.append((int(lid), name, path))
            elif sub.lower() != 'carica_archivio_esito.csv':
                print(f'  salto il file "{sub}": il nome deve essere ID_FORNITORE_OF@nome_file')
            continue
        if not sub.isdigit():
            print(f'  salto la cartella "{sub}": il nome deve essere l\'ID_FORNITORE_OF')
            continue
        for name in sorted(os.listdir(path)):
            fp = os.path.join(path, name)
            if os.path.isfile(fp):
                jobs.append((int(sub), name, fp))
    print(f'{len(jobs)} file da elaborare')

    rows, counts = [], {}
    jobs.sort(key=lambda j: (j[0], j[1]))
    for i, (lid, name, fp) in enumerate(jobs, 1):
        size = os.path.getsize(fp)
        mime = mimetypes.guess_type(name)[0] or 'application/octet-stream'
        if size > MAX_MB * 1024 * 1024:
            esito, msg = 'troppo grande', f'{size / 1048576:.0f} MB: caricarlo a mano nella cartella "Gestione precedente" del fornitore'
        elif size == 0:
            esito, msg = 'vuoto', ''
        elif a.prova:
            esito, msg = 'da caricare', ''
        else:
            with open(fp, 'rb') as fh:
                data = fh.read()
            qs = urllib.parse.urlencode({'legacy_id': lid, 'name': name})
            for attempt in range(3):
                st, js = call('PUT', f'{api}?{qs}', a.token, data, mime)
                if st < 500:
                    break
                time.sleep(5 * (attempt + 1))
            esito = js.get('esito') if st == 200 else 'errore'
            msg = '' if st == 200 else f"{st}: {js.get('error', '')}"
        counts[esito] = counts.get(esito, 0) + 1
        rows.append(dict(id_fornitore=lid, file=name, kb=round(size / 1024), esito=esito, dettaglio=msg))
        print(f'[{i}/{len(jobs)}] {lid}/{name}: {esito} {msg}')

    out = 'carica_archivio_esito.csv'
    with open(out, 'w', newline='', encoding='utf-8-sig') as fh:
        w = csv.DictWriter(fh, fieldnames=['id_fornitore', 'file', 'kb', 'esito', 'dettaglio'], delimiter=';')
        w.writeheader()
        w.writerows(rows)
    print('Riepilogo:', ', '.join(f'{k} {v}' for k, v in counts.items()) or 'nessun file')
    print(f'Esito dettagliato in {out}')


if __name__ == '__main__':
    main()
