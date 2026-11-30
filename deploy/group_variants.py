#!/usr/bin/env python3
"""Regroupe les variantes d'un même produit (formats d'un parfum, teintes d'un maquillage).

Les produits qui partagent le même `group_code` s'affichent comme UN seul produit sur le site,
avec un sélecteur de format (ou des pastilles de teintes) sur la fiche produit.

Sources, dans l'ordre :
  1. le fichier du client `*toutes_marques*.xlsx` (export WooCommerce) : chaque « variation » pointe
     vers son produit « variable » parent (colonne Parent) ; la contenance donne le libellé (« 100 ml ») ;
  2. pour les produits restants : même marque + même nom une fois le volume final retiré
     (« Bitter Peach - 50 ml » / « Bitter Peach 30 ml » → « Bitter Peach »).

Un groupe n'est créé que s'il réunit au moins 2 produits présents dans la base. Les libellés et couleurs
déjà saisis à la main dans le back-office ne sont jamais écrasés.

Usage : python deploy/group_variants.py            (écrit deploy/group-variants.sql)
        python deploy/group_variants.py --apply    (écrit puis exécute sur la base locale)
"""
import collections, glob, os, re, subprocess, sys, unicodedata
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MYSQL = os.environ.get('MYSQL', r'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe')
DB = ['-h127.0.0.1', '-P3307', '-uroot', 'baia', '--default-character-set=utf8mb4']
SIZE = re.compile(r'\s*[-–]?\s*(\d+(?:[.,]\d+)?)\s*(ml|g|cl|oz|kg|l)\s*$', re.I)


def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', str(s or '')) if unicodedata.category(c) != 'Mn')


def spaced(vol):
    m = re.match(r'^\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\s*$', str(vol or ''))
    return f'{m.group(1).replace(".", ",")} {m.group(2).lower()}' if m else None


def q(v):
    return 'NULL' if v is None else "'" + str(v).replace('\\', '\\\\').replace("'", "\\'") + "'"


def db_products():
    out = subprocess.run([MYSQL, *DB, '-N', '-B', '-e', 'SELECT id, sku, brand_id, name, IFNULL(variant_label, \'\') FROM products'],
                         capture_output=True, check=True).stdout.decode('utf-8')
    rows = []
    for line in out.splitlines():
        pid, sku, bid, name, label = line.split('\t')
        rows.append({'id': int(pid), 'sku': sku, 'brand': int(bid), 'name': name, 'label': label})
    return rows


def from_client_file():
    """EAN -> (code parent, libellé du format ou None)."""
    files = glob.glob(os.path.join(ROOT, '*toutes_marques*.xlsx'))
    if not files:
        print('(fichier *toutes_marques*.xlsx absent : seule la règle par nom est utilisée)')
        return {}
    ws = openpyxl.load_workbook(files[0], read_only=True, data_only=True).active
    rows = list(ws.iter_rows(values_only=True))
    H = [str(h).strip() for h in rows[0]]
    m = {}
    for r in rows[1:]:
        d = dict(zip(H, r))
        if d.get('Type') != 'variation' or not d.get('Parent'):
            continue
        ean = re.sub(r'\D', '', str(d.get('GTIN, UPC, EAN ou ISBN') or ''))
        if ean:
            m[ean] = (str(d['Parent']).strip(), spaced(d.get('Contenance')))
    return m


def main():
    prods = db_products()
    client = from_client_file()
    assign = {}  # id -> (group, label)

    # 1) fichier du client
    groups = collections.defaultdict(list)
    for p in prods:
        if p['sku'] in client:
            groups[client[p['sku']][0]].append(p)
    for code, items in groups.items():
        if len(items) < 2:
            continue
        for p in items:
            assign[p['id']] = (code[:60], client[p['sku']][1])

    # 2) même marque + même nom sans le volume final
    groups = collections.defaultdict(list)
    for p in prods:
        if p['id'] in assign:
            continue
        m = SIZE.search(p['name'])
        if not m:
            continue
        stem = fold(SIZE.sub('', p['name'])).lower()
        stem = re.sub(r'[^a-z0-9]+', '-', stem).strip('-')
        if stem:
            groups[(p['brand'], stem)].append((p, spaced(m.group(1) + m.group(2))))
    for (bid, stem), items in groups.items():
        if len(items) < 2:
            continue
        code = f'N{bid}-{stem}'[:60]
        for p, label in items:
            assign[p['id']] = (code, label)

    keep = {p['id']: p['label'] for p in prods}
    lines = ['-- Généré par deploy/group_variants.py — regroupement des variantes (idempotent)', 'SET NAMES utf8mb4;',
             'UPDATE products SET group_code = NULL;']
    for pid, (code, label) in sorted(assign.items()):
        if keep.get(pid):  # libellé saisi à la main : on garde
            lines.append(f'UPDATE products SET group_code = {q(code)} WHERE id = {pid};')
        else:
            lines.append(f'UPDATE products SET group_code = {q(code)}, variant_label = {q(label)} WHERE id = {pid};')
    path = os.path.join(ROOT, 'deploy', 'group-variants.sql')
    open(path, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines) + '\n')

    n_groups = len({c for c, _ in assign.values()})
    with_label = sum(1 for c, l in assign.values() if l)
    print(f'{len(assign)} produits regroupés en {n_groups} produits (dont {with_label} variantes avec un format, {len(assign) - with_label} teintes sans nom).')
    print('SQL :', path)
    if '--apply' in sys.argv:
        subprocess.run([MYSQL, *DB], stdin=open(path, 'rb'), check=True)
        print('appliqué sur la base locale.')


if __name__ == '__main__':
    main()
