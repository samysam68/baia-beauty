#!/usr/bin/env python3
"""Importe les 3 fichiers du client (toutes_marques.xlsx, Dr. Jart Référencement FY26.xlsx, TOM.csv) dans la base.

Génère `deploy/client-import.sql` (idempotent : on peut le relancer), qui :
  - ajoute les marques manquantes ;
  - ajoute les produits nouveaux (clé = code EAN = SKU) avec prix en euros (price_eur) → prix en dinars = euros × taux (réglage « eurRate ») ;
  - COMPLÈTE les produits déjà en base (descriptions, conseils, détails, stock, photos) SANS toucher à leur nom, marque, catégorie ni prix ;
  - remplace les photos par les liens fournis dans les fichiers.

Usage : python deploy/import_client_files.py            (écrit le SQL)
        python deploy/import_client_files.py --apply    (écrit puis exécute sur la base locale)
Pour une base distante : php deploy/render/import_db.php deploy/client-import.sql
"""
import csv, glob, html, io, os, re, subprocess, sys, unicodedata
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RATE = 177.6
MYSQL = os.environ.get('MYSQL', r'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe')
csv.field_size_limit(10 ** 9)


# ------------------------------------------------------------------ utilitaires
def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFD', str(s or '')) if unicodedata.category(c) != 'Mn')


def slugify(s):
    return re.sub(r'[^a-z0-9]+', '-', fold(s).lower()).strip('-')


def clean(v):
    """Texte propre : entités HTML, balises, retours à la ligne, espaces."""
    if v is None:
        return ''
    s = html.unescape(str(v)).replace('\\n', '\n').replace('\r', '')
    s = re.sub(r'<br\s*/?>', '\n', s, flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    s = re.sub(r'[ \t\xa0]+', ' ', s)
    s = re.sub(r'\n[ ]+', '\n', s)
    s = re.sub(r'\n{3,}', '\n\n', s)
    return s.strip()


def first(*vals):
    for v in vals:
        c = clean(v)
        if c:
            return c
    return ''


def num(v):
    try:
        return round(float(str(v).replace(',', '.').strip()), 2)
    except (TypeError, ValueError):
        return None


def spaced(vol):
    """'50ml' -> '50 ml'"""
    m = re.match(r'^\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\s*$', str(vol or ''))
    return f'{m.group(1)} {m.group(2).lower()}' if m else clean(vol)


def q(v):
    if v is None:
        return 'NULL'
    s = str(v).replace('\x00', '').replace('\\', '\\\\').replace("'", "\\'")
    return "'" + s + "'"


# ------------------------------------------------------------------ marques
EXISTING_BRAND_SLUGS = {'tom ford': 'tom-ford', 'jo malone': 'jo-malone', 'prada': 'prada', 'valentino': 'valentino', 'burberry': 'burberry', 'calvin klein': 'calvin-klein',
                        'chloe': 'chlo-e', 'gucci': 'gucci', 'hugo boss': 'hugo-boss', 'marc jacobs': 'marc-jacobs', 'narciso rodriguez': 'narciso-rodriguez',
                        'issey miyake': 'issey-miyake', 'zadig & voltaire': 'zadig-voltaire', 'serge lutens': 'serge-lutens', 'clinique': 'clinique', 'dr.jart+': 'dr-jart'}
BRAND_NAMES = {
    'dior': 'Dior', 'givenchy': 'Givenchy', 'kiehls': "Kiehl's", 'kerastase': 'Kérastase', "l'oreal professionnel": "L'Oréal Professionnel", 'it cosmetics': 'IT Cosmetics',
    'melvita': 'Melvita', 'redken': 'Redken', 'erborian': 'Erborian', 'helena rubinstein': 'Helena Rubinstein', 'mugler': 'Mugler', 'maison margiela': 'Maison Margiela',
    'armani prive': 'Armani Privé', 'cacharel': 'Cacharel', 'diesel': 'Diesel', 'viktor & rolf': 'Viktor & Rolf', 'shiseido exclu': 'Shiseido', 'shiseido': 'Shiseido',
    'chloe': 'Chloé', 'steampod': 'Steampod', 'miu miu': 'Miu Miu', 'ralph lauren': 'Ralph Lauren', 'davidoff': 'Davidoff', 'lacoste': 'Lacoste', 'lancaster': 'Lancaster',
    'rabanne': 'Rabanne', 'nina ricci': 'Nina Ricci', 'jean paul gaultier': 'Jean Paul Gaultier', 'carolina herrera': 'Carolina Herrera', 'kenzo': 'Kenzo', 'armani': 'Armani',
    'yves saint laurent': 'Yves Saint Laurent', 'frederic malle': 'Frédéric Malle', 'bobbi brown': 'Bobbi Brown', 'kilian': 'Kilian Paris', 'kilian paris': 'Kilian Paris', 'dr. jart+': 'Dr.Jart+', 'dr.jart+': 'Dr.Jart+', 'dr jart+': 'Dr.Jart+',
}


def brand_of(raw):
    key = fold(raw).lower().strip()
    name = BRAND_NAMES.get(key)
    if not name:
        name = ' '.join(w.capitalize() for w in str(raw).split())
    slug = EXISTING_BRAND_SLUGS.get(fold(name).lower()) or slugify(name)
    return name, slug


# ------------------------------------------------------------------ catégories
def category_of(path, name='', sub=''):
    p = fold(path or '').lower()
    n = fold(f'{name} {sub}').lower()
    if p.startswith('accessoires') and 'bougie' in p:
        return 'home'
    if p.startswith('accessoires'):
        return 'tools'
    if p.startswith('diffuseur'):
        return 'home'
    if p.startswith('parfum'):
        return 'fragrance'
    if p.startswith('homme'):
        if 'deodorant' in p or 'corps' in p:
            return 'body'
        if any(k in p for k in ('parfum', 'toilette', 'cologne')):
            return 'fragrance'
        return 'skincare'
    if p.startswith('visage') or p.startswith('soins asiatiques') or p.startswith('parapharmacie'):
        return 'skincare'
    if p.startswith('cheveux'):
        return 'hair'
    if p.startswith('maquillage'):
        return 'makeup'
    if p.startswith('corps'):
        return 'body'
    # Idées cadeaux, nouveautés, sans catégorie : on devine
    if 'parfum' in p or 'parfum' in n or 'eau de' in n or 'cologne' in n:
        return 'fragrance'
    if any(k in p + ' ' + n for k in ('maquillage', 'mascara', 'rouge', 'fond de teint', 'palette', 'vernis', 'gloss', 'eye', 'diorshow', 'lipstick', 'poudre')):
        return 'makeup'
    if any(k in n for k in ('shampo', 'masque cheveu', 'cheveux', 'coiffant', 'serum cheveu')):
        return 'hair'
    return 'skincare'


# ------------------------------------------------------------------ fiche « Détails »
def details(benefits='', top='', heart='', base='', notes_raw='', ingredients='', genre='', texture='', fmt='', pack='', vol=''):
    out = []
    if benefits:
        out.append('Bénéfices\n' + benefits)
    notes = []
    if top: notes.append('Tête : ' + top)
    if heart: notes.append('Cœur : ' + heart)
    if base: notes.append('Fond : ' + base)
    if notes:
        out.append('Notes olfactives\n' + '\n'.join(notes))
    elif notes_raw and fold(notes_raw).lower() not in ('senteur',):
        out.append('Notes olfactives\n' + notes_raw)
    if ingredients:
        ing = re.sub(r'^\s*[\d\s-]*INGREDIENTS?\s*:?\s*', '', ingredients, flags=re.I).strip() or ingredients
        out.append('Ingrédients\n' + ing)
    car = []
    g = {'FEMME': 'Femme', 'HOMME': 'Homme', 'MIXTE': 'Mixte'}.get(str(genre or '').strip().upper(), '')
    if g: car.append('Genre : ' + g)
    if texture: car.append('Texture : ' + texture)
    if fmt: car.append('Format : ' + fmt)
    if pack: car.append('Conditionnement : ' + pack)
    if vol: car.append('Contenance : ' + spaced(vol))
    if car:
        out.append('Caractéristiques\n' + '\n'.join(car))
    return '\n\n'.join(out)


def urls_of(*cells):
    seen, out = set(), []
    for c in cells:
        for u in re.split(r'[,\s]+(?=https?://)', str(c or '').strip()):
            u = u.strip().strip(',')
            if u.startswith('http') and len(u) <= 255 and u not in seen:
                seen.add(u)
                out.append(u)
    return out[:12]


PRODUCTS = []   # dicts
IMAGES = []     # (sku, url, sort, main)


def add_product(**p):
    PRODUCTS.append(p)
    for i, u in enumerate(p.pop('images', [])):
        IMAGES.append((p['sku'], u, i, 1 if i == 0 else 0))


# ------------------------------------------------------------------ 1) toutes_marques.xlsx
def read_marques():
    f = glob.glob(os.path.join(ROOT, '*toutes_marques*.xlsx'))[0]
    ws = openpyxl.load_workbook(f, data_only=True).active
    rows = list(ws.iter_rows(values_only=True))
    H = [re.sub(r"[’ʼ`´]", "'", str(h)).strip() for h in rows[0]]
    D = [dict(zip(H, r)) for r in rows[1:] if any(c not in (None, '') for c in r)]
    parents = {d['UGS']: d for d in D if d['Type'] == 'variable'}
    n = 0
    for k in D:
        if k['Type'] != 'variation':
            continue
        par = parents.get(k['Parent'])
        if not par:
            continue
        ean = re.sub(r'\D', '', str(k['GTIN, UPC, EAN ou ISBN'] or ''))
        eur = num(k['Tarif régulier'])
        if not ean or eur is None or eur <= 0:
            continue
        g = lambda col: first(k.get(col), par.get(col))
        brand, bslug = brand_of(par['Marque source'])
        vol = g('Contenance')
        title = clean(par['Nom']) or clean(par.get('Méta : sub_title')) or clean(par.get('Description courte'))[:80]
        sub = clean(par.get('Méta : sub_title'))
        name = title if (not sub or fold(sub).lower() in fold(title).lower()) else f'{title} - {sub}'
        if vol:
            name = f'{name} {spaced(vol)}'
        d = details(benefits=g('Bénéfices'), top=g('Notes de tête'), heart=g('Notes de cœur'), base=g('Notes de fond'), notes_raw=g('Méta : custom_tabs_2_tab_contents'),
                    ingredients=g('Méta : custom_tabs_1_tab_contents'), genre=k.get('Genre') or par.get('Genre'), texture=g('Format produit'), fmt='', pack=g('Type de packaging'), vol=vol)
        add_product(sku=ean, brand=brand, bslug=bslug, cat=category_of(par.get('Catégories'), title, sub), name=name[:185],
                    desc=first(par.get('Description'), par.get('Description courte')), howto=g('Méta : custom_tabs_0_tab_contents'), details=d,
                    price_eur=eur, stock=int(num(k.get('Stock')) or 0), active=1, code=str(k.get('Code article') or ''),
                    images=urls_of(k.get('Images'), k.get('Photos supplémentaires')) or urls_of(par.get('Images'), par.get('Photos supplémentaires')), src='marques')
        n += 1
    return n


TOM_PREFIX = {'TOMF': 'Tom Ford', 'FRED': 'Frédéric Malle', 'BOBI': 'Bobbi Brown', 'KILI': 'Kilian'}


# ------------------------------------------------------------------ 2) TOM.csv (export WooCommerce abîmé par Excel : on reconstitue les fiches)
def read_tom():
    txt = open(os.path.join(ROOT, 'TOM.csv'), 'rb').read().decode('utf-8-sig')
    lines = []
    for l in txt.split('\n'):
        l = l.rstrip('\r')
        l = re.sub(r';{1,7}$', '', l)  # Excel ajoute 7 « ; » (parfois moins sur les longues lignes)
        if len(l) >= 2 and l.startswith('"') and l.endswith('"'):
            l = l[1:-1].replace('""', '"')
        lines.append(l)
    start = re.compile(r'^\d+,(variable|variation|simple),')
    recs, cur = [], None
    for l in lines[1:]:
        if start.match(l):
            if cur is not None:
                recs.append(cur)
            cur = [l]
        elif cur is not None:
            cur.append(l)
    if cur:
        recs.append(cur)
    H = next(csv.reader(io.StringIO(lines[0])))
    D = []
    for r in recs:
        try:
            f = next(csv.reader(io.StringIO('\n'.join(r))))
        except Exception:
            continue
        IMG = H.index('Images')
        j = IMG + 1
        while j < len(f) and j > IMG and f[j].strip().startswith('http'):
            j += 1
        if j > IMG + 1:  # liste d'images éclatée en plusieurs champs : on la recolle
            f = f[:IMG] + [', '.join(x.strip() for x in f[IMG:j])] + f[j:]
        if len(f) > len(H):
            # fiche dont la colonne « Swatches » (JSON) est abîmée : on garde les 40 premières colonnes (nom, descriptions, catégories, images)
            if f[1] != 'variable':
                continue
            f = f[:H.index('Swatches Attributes')]
        D.append(dict(zip(H, f + [''] * (len(H) - len(f)))))
    parents = {d['UGS']: d for d in D if d['Type'] == 'variable'}
    n = 0
    for k in D:
        if k['Type'] != 'variation':
            continue
        par = parents.get(k['Parent'])
        ean = re.sub(r'\D', '', k['GTIN, UPC, EAN ou ISBN'])
        eur = num(k['Tarif régulier'])
        if not par or not ean or eur is None or eur <= 0:
            continue
        tabs = {}
        for i in range(3):
            t = clean(par.get(f'Méta : custom_tabs_{i}_tab_title')).lower()
            tabs[t] = clean(par.get(f'Méta : custom_tabs_{i}_tab_contents'))
        howto = next((v for t, v in tabs.items() if 'conseil' in t), '')
        ingr = next((v for t, v in tabs.items() if 'ingr' in t), '')
        notes = next((v for t, v in tabs.items() if 'notes' in t), '')
        benef = next((v for t, v in tabs.items() if 'n\u00e9fices' in t or 'nefices' in fold(t)), '')
        name = re.sub(r'\s*-\s*(\d+(?:[.,]\d+)?)\s*(ml|g|cl|l|oz)\s*$', r' \1 \2', clean(k['Nom']), flags=re.I)
        mm = re.search(r'Marques > ([^,]+)', par['Catégories'])
        bname, bslug = brand_of(mm.group(1).strip() if mm else TOM_PREFIX.get(par['UGS'].split('-')[0], par['UGS'].split('-')[0]))
        stock = int(num(k['Stock']) or 0)
        active = 0 if par['Publié'].strip() == '-1' or k['Publié'].strip() == '-1' else 1
        d = details(benefits=benef, notes_raw=notes, ingredients=ingr, vol=k['Valeur(s) de l’attribut 1'])
        add_product(sku=ean, brand=bname, bslug=bslug, cat=category_of(next((x.strip() for x in par['Catégories'].split(',') if x.strip() and not x.strip().startswith('Marques')), ''), name), name=name[:185],
                    desc=first(par['Description'], par['Description courte']), howto=howto, details=d, price_eur=eur, stock=stock, active=active, code='',
                    images=urls_of(k['Images']) or urls_of(par['Images']), src='tom')
        n += 1
    return n


# ------------------------------------------------------------------ 3) Dr. Jart
def read_jart():
    f = [x for x in glob.glob(os.path.join(ROOT, '*.xlsx')) if 'Jart' in os.path.basename(x)][0]
    ws = openpyxl.load_workbook(f, data_only=True).active
    n = 0
    for r in list(ws.iter_rows(values_only=True))[1:]:
        if not r[3]:
            continue
        ean = re.sub(r'\D', '', str(int(r[3])) if isinstance(r[3], (int, float)) else str(r[3]))
        eur = num(r[9])
        if not ean or eur is None or eur <= 0:
            continue
        bname, bslug = brand_of('Dr.Jart+')
        cat = 'body' if fold(r[0] or '').lower().startswith('soin corps') else 'skincare'
        vol = clean(r[11])
        d = details(benefits=clean(r[14]), ingredients=clean(r[16]), genre=clean(r[7]), texture=clean(r[17]), fmt='', pack=clean(r[18]), vol=vol)
        add_product(sku=ean, brand=bname, bslug=bslug, cat=cat, name=clean(r[6])[:185] or clean(r[5]), desc=first(r[13], r[12]), howto=clean(r[15]), details=d,
                    price_eur=eur, stock=None, active=1, code='', images=[], src='jart')
        n += 1
    return n


# ------------------------------------------------------------------ SQL
def build_sql():
    # noms en double (même marque) : on ajoute la référence pour les distinguer
    seen = {}
    for p in PRODUCTS:
        seen.setdefault((p['bslug'], p['name'].lower()), []).append(p)
    dup = 0
    for lst in seen.values():
        if len(lst) > 1:
            for p in lst:
                dup += 1
                p['name'] = (p['name'] + f" (réf. {p['code'] or p['sku'][-6:]})")[:190]
    for p in PRODUCTS:
        p['slug'] = (slugify(p['name'])[:150] + '-' + p['sku'])[:190]
        p['price'] = round(p['price_eur'] * RATE, 2)

    out = ['-- BAÏA BEAUTY : import des fichiers du client (généré par deploy/import_client_files.py)', 'SET NAMES utf8mb4;', 'SET FOREIGN_KEY_CHECKS=0;',
           'DROP TABLE IF EXISTS stage_products;', 'DROP TABLE IF EXISTS stage_images;', 'DROP TABLE IF EXISTS stage_brands;',
           'CREATE TABLE stage_products (sku VARCHAR(60) PRIMARY KEY, brand_slug VARCHAR(120), cat_slug VARCHAR(100), slug VARCHAR(190), name VARCHAR(190), description MEDIUMTEXT, how_to MEDIUMTEXT, details MEDIUMTEXT, price DECIMAL(10,2), price_eur DECIMAL(10,2), stock INT NULL, is_active TINYINT) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;',
           'CREATE TABLE stage_images (id INT AUTO_INCREMENT PRIMARY KEY, sku VARCHAR(60), url VARCHAR(255), sort_order INT, is_main TINYINT, KEY(sku)) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;',
           'CREATE TABLE stage_brands (slug VARCHAR(120) PRIMARY KEY, name VARCHAR(150)) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;']
    brands = {p['bslug']: p['brand'] for p in PRODUCTS}
    out.append('INSERT INTO stage_brands (slug, name) VALUES ' + ','.join(f'({q(s)},{q(n)})' for s, n in sorted(brands.items())) + ';')
    cols = '(sku,brand_slug,cat_slug,slug,name,description,how_to,details,price,price_eur,stock,is_active)'
    for i in range(0, len(PRODUCTS), 40):
        rows = [f"({q(p['sku'])},{q(p['bslug'])},{q(p['cat'])},{q(p['slug'])},{q(p['name'])},{q(p['desc'])},{q(p['howto'])},{q(p['details'])},{p['price']},{p['price_eur']},{'NULL' if p['stock'] is None else p['stock']},{p['active']})" for p in PRODUCTS[i:i + 40]]
        out.append(f'INSERT INTO stage_products {cols} VALUES ' + ','.join(rows) + ';')
    for i in range(0, len(IMAGES), 300):
        out.append('INSERT INTO stage_images (sku,url,sort_order,is_main) VALUES ' + ','.join(f'({q(s)},{q(u)},{o},{m})' for s, u, o, m in IMAGES[i:i + 300]) + ';')
    out += [
        'INSERT INTO brands (slug, name, is_active) SELECT slug, name, 1 FROM stage_brands ON DUPLICATE KEY UPDATE slug = brands.slug;',
        # nouveaux produits ; pour les produits déjà en base : seuls les textes sont complétés (nom, marque, catégorie, prix inchangés)
        'INSERT INTO products (brand_id, category_id, sku, slug, name, description_fr, how_to_fr, details_fr, price, price_eur, stock, is_active, created_at) '
        'SELECT b.id, c.id, s.sku, s.slug, s.name, s.description, s.how_to, s.details, s.price, s.price_eur, COALESCE(s.stock, 0), s.is_active, UTC_TIMESTAMP() '
        'FROM stage_products s JOIN brands b ON b.slug = s.brand_slug JOIN categories c ON c.slug = s.cat_slug '
        'ON DUPLICATE KEY UPDATE '
        "description_fr = IF(CHAR_LENGTH(IFNULL(VALUES(description_fr), '')) > 0, VALUES(description_fr), products.description_fr), "
        "how_to_fr = IF(CHAR_LENGTH(IFNULL(VALUES(how_to_fr), '')) > 0, VALUES(how_to_fr), products.how_to_fr), "
        "details_fr = IF(CHAR_LENGTH(IFNULL(VALUES(details_fr), '')) > 0, VALUES(details_fr), products.details_fr);",
        'UPDATE products p JOIN stage_products s ON s.sku = p.sku SET p.stock = s.stock WHERE s.stock IS NOT NULL;',
        'DELETE i FROM product_images i JOIN products p ON p.id = i.product_id JOIN (SELECT DISTINCT sku FROM stage_images) x ON x.sku = p.sku;',
        'INSERT INTO product_images (product_id, url, alt, sort_order, is_main) SELECT p.id, t.url, LEFT(p.name, 190), t.sort_order, t.is_main FROM stage_images t JOIN products p ON p.sku = t.sku;',
        "INSERT INTO product_images (product_id, url, alt, sort_order, is_main) SELECT p.id, '/brand/placeholder.png', LEFT(p.name, 190), 0, 1 FROM products p WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id);",
        "UPDATE products SET price = ROUND(price_eur * (SELECT CAST(setting_value AS DECIMAL(12,4)) FROM settings WHERE setting_key = 'eurRate'), 2) WHERE price_eur IS NOT NULL AND price_eur > 0 AND EXISTS (SELECT 1 FROM settings WHERE setting_key = 'eurRate');",
        'DROP TABLE stage_products;', 'DROP TABLE stage_images;', 'DROP TABLE stage_brands;', 'SET FOREIGN_KEY_CHECKS=1;']
    return '\n'.join(out) + '\n', dup


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    a = read_marques(); b = read_tom(); c = read_jart()
    print(f'lus : toutes_marques={a}  TOM={b}  Dr.Jart={c}  -> {len(PRODUCTS)} produits, {len(IMAGES)} images')
    skus = [p['sku'] for p in PRODUCTS]
    print('EAN en double entre fichiers :', len(skus) - len(set(skus)))
    sql, dup = build_sql()
    path = os.path.join(ROOT, 'deploy', 'client-import.sql')
    open(path, 'w', encoding='utf-8', newline='\n').write(sql)
    print(f'écrit {path} ({len(sql) // 1024} Ko) | noms rendus uniques : {dup}')
    import collections
    print('catégories :', dict(collections.Counter(p['cat'] for p in PRODUCTS)))
    withimg = {i[0] for i in IMAGES}
    print('produits sans image :', sum(1 for s in set(skus) if s not in withimg))
    if '--apply' in sys.argv:
        r = subprocess.run([MYSQL, '-h127.0.0.1', '-P3307', '-uroot', '--default-character-set=utf8mb4', 'baia'], input=sql.encode('utf-8'), capture_output=True)
        print('exécution locale :', 'OK' if r.returncode == 0 else 'ERREUR ' + r.stderr.decode('utf-8', 'replace')[:600])


if __name__ == '__main__':
    main()
