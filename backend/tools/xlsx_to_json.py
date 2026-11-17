"""Convertit docs/Catalogue-produits-BAIA.xlsx (onglet Produits) en JSON pour `php bin/console app:import-catalog`.
Usage : python tools/xlsx_to_json.py [fichier.xlsx] [sortie.json]"""
import json, sys, os
from openpyxl import load_workbook

src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'Catalogue-produits-BAIA.xlsx')
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), 'catalogue.json')
wb = load_workbook(src, data_only=True)
ws = wb['Produits']
head = [c.value for c in ws[1]]
ix = {h: i for i, h in enumerate(head)}


def g(row, name):
    v = row[ix[name]].value
    return '' if v is None else v


def num(v):
    try:
        return float(v) if v not in ('', None) else None
    except (TypeError, ValueError):
        return None


items = []
for row in ws.iter_rows(min_row=2):
    if not g(row, 'EAN (SKU)'):
        continue
    items.append({
        'active': str(g(row, 'Actif')).strip().upper() != 'NON',
        'brand': str(g(row, 'Marque')).strip(),
        'category': str(g(row, 'Catégorie site')).strip(),
        'sku': str(g(row, 'EAN (SKU)')).strip(),
        'name': str(g(row, 'Nom FR') or g(row, 'Désignation (PDF)')).strip(),
        'name_en': str(g(row, 'Nom EN')).strip(),
        'name_ar': str(g(row, 'Nom AR')).strip(),
        'size': str(g(row, 'Contenance')).strip(),
        'price': num(g(row, 'Prix vente DZD')),
        'promo': num(g(row, 'Prix promo DZD')),
        'stock': int(num(g(row, 'Stock')) or 0),
        'desc_fr': str(g(row, 'Description FR')).strip(),
        'image': str(g(row, 'Image (nom de fichier)')).strip(),
    })
brands = {}
if 'Marques' in wb.sheetnames:
    for r in wb['Marques'].iter_rows(min_row=2, values_only=True):
        if r[0] and r[0] != 'TOTAL':
            brands[str(r[0])] = {'logo': str(r[4] or '').strip(), 'desc_fr': str(r[5] or '').strip()}
json.dump({'products': items, 'brands': brands}, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print(len(items), 'produits ->', os.path.abspath(out))
