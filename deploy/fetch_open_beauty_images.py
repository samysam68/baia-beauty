#!/usr/bin/env python3
"""Cherche une photo libre pour chaque produit SANS image affichable, par code EAN, dans Open Beauty Facts (openbeautyfacts.org).

Les photos d'Open Beauty Facts sont sous licence CC BY-SA : on peut les afficher à condition de citer la source (le site la cite sur la fiche produit).
On enregistre le LIEN de la photo (rien n'est copié sur notre serveur) : elle fonctionne donc aussi sur Render.

Le script se présente honnêtement, attend entre deux requêtes (0,7 s ≈ 85 requêtes/min) et garde un cache (deploy/obf-cache.json) : il peut être relancé.

Usage :
  python deploy/fetch_open_beauty_images.py --limit 30        (essai sur 30 produits)
  python deploy/fetch_open_beauty_images.py                   (tous les produits sans image ; ~1 h)
  python deploy/fetch_open_beauty_images.py --apply           (écrit deploy/obf-images.sql ET l'applique à la base locale)
Pour la base distante : php deploy/render/import_db.php deploy/obf-images.sql
"""
import argparse, json, os, subprocess, sys, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MYSQL = os.environ.get('MYSQL', r'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe')
CACHE = os.path.join(ROOT, 'deploy', 'obf-cache.json')
UA = 'BAIA-image-importer/1.0 (boutique beaute; contact via le site)'


def sql(query, db='baia'):
    r = subprocess.run([MYSQL, '-h127.0.0.1', '-P3307', '-uroot', '--default-character-set=utf8mb4', '-N', '-B', db], input=query.encode('utf-8'), capture_output=True)
    if r.returncode:
        sys.exit('Erreur MySQL : ' + r.stderr.decode('utf-8', 'replace')[:300])
    return [l for l in r.stdout.decode('utf-8').split('\n') if l.strip()]


def q(s):
    return "'" + str(s).replace('\\', '\\\\').replace("'", "\\'") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--delay', type=float, default=0.7)
    ap.add_argument('--apply', action='store_true')
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    cache = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
    rows = sql("SELECT p.sku FROM products p WHERE p.is_active = 1 AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id AND i.url NOT LIKE '/brand/placeholder%' AND i.url NOT LIKE '%marionnaud%') ORDER BY p.id")
    skus = [r.strip() for r in rows if r.strip().isdigit()]
    todo = [s for s in skus if s not in cache]
    if a.limit:
        todo = todo[:a.limit]
    print(f'{len(skus)} produits sans image affichable | {len(skus) - len([s for s in skus if s in cache])} à interroger | cache : {len(cache)}')
    t0 = time.time(); hits = 0; stop = False
    for n, sku in enumerate(todo, 1):
        url = f'https://world.openbeautyfacts.org/api/v2/product/{sku}.json?fields=code,image_front_url'
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30) as r:
                    d = json.loads(r.read().decode('utf-8'))
                img = (d.get('product') or {}).get('image_front_url') if d.get('status') == 1 else None
                cache[sku] = img if img and len(img) <= 255 else None
                hits += 1 if cache[sku] else 0
                break
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    cache[sku] = None
                    break
                if e.code == 429:
                    print('  limite de débit atteinte : pause 60 s')
                    time.sleep(60)
                else:
                    time.sleep(3)
            except Exception:
                time.sleep(3)
        else:
            print(f'  échec réseau répété pour {sku} : arrêt (relancez, le cache est conservé)')
            stop = True
        if n % 50 == 0:
            json.dump(cache, open(CACHE, 'w', encoding='utf-8'))
            print(f'  {n}/{len(todo)} · photos trouvées {hits} · {int(time.time() - t0)} s')
        if stop:
            break
        time.sleep(a.delay)
    json.dump(cache, open(CACHE, 'w', encoding='utf-8'))
    found = {s: u for s, u in cache.items() if u and s in set(skus)}
    print(f'Terminé : {len(found)} photo(s) libre(s) trouvée(s) sur {len(skus)} produits sans image ({round(100 * len(found) / max(len(skus), 1))} %).')

    out = ['SET NAMES utf8mb4;', 'DROP TABLE IF EXISTS stage_obf;', 'CREATE TABLE stage_obf (sku VARCHAR(60) PRIMARY KEY, url VARCHAR(255)) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;']
    items = sorted(found.items())
    for i in range(0, len(items), 200):
        out.append('INSERT INTO stage_obf (sku, url) VALUES ' + ','.join(f'({q(s)},{q(u)})' for s, u in items[i:i + 200]) + ';')
    out += ['DELETE i FROM product_images i JOIN products p ON p.id = i.product_id JOIN stage_obf o ON o.sku = p.sku;',
            'INSERT INTO product_images (product_id, url, alt, sort_order, is_main) SELECT p.id, o.url, LEFT(p.name, 190), 0, 1 FROM stage_obf o JOIN products p ON p.sku = o.sku;',
            'DROP TABLE stage_obf;']
    path = os.path.join(ROOT, 'deploy', 'obf-images.sql')
    open(path, 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')
    print('écrit', path)
    if a.apply:
        r = subprocess.run([MYSQL, '-h127.0.0.1', '-P3307', '-uroot', '--default-character-set=utf8mb4', 'baia'], input=('\n'.join(out) + '\n').encode('utf-8'), capture_output=True)
        print('base locale :', 'mise à jour' if r.returncode == 0 else 'ERREUR ' + r.stderr.decode('utf-8', 'replace')[:300])


if __name__ == '__main__':
    main()
