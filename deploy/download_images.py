#!/usr/bin/env python3
"""Télécharge les images produits qui pointent vers un site externe et les héberge sur le site (dossier backend/public/uploads/products).

Pourquoi : un lien externe peut être bloqué, modifié ou supprimé par son propriétaire. Une copie locale est plus rapide et durable.
Important : n'utilisez ce script que pour des images dont vous avez le droit de vous servir (autorisation du propriétaire).

Le script se présente honnêtement (User-Agent BAIA-image-importer), attend entre deux téléchargements et S'ARRÊTE si le serveur
répond « interdit » (403/401) plusieurs fois de suite : il ne cherche jamais à contourner une protection.

Usage :
  python deploy/download_images.py --host concorde-cse --limit 20            (essai : télécharge, ne touche pas la base)
  python deploy/download_images.py --host marionnaud --apply                 (télécharge ET remplace les liens dans la base locale)
  python deploy/download_images.py --apply --resume                          (reprend là où il s'est arrêté : les fichiers déjà présents sont ignorés)
Options : --delay 0.7 (secondes entre deux images) · --max-side 1200 (réduit les grandes images, nécessite Pillow) · --dest <dossier>
Pour la base distante : lancer le script en local avec --apply, puis réimporter la table product_images (ou lancer le script sur le serveur).
"""
import argparse, io, os, re, subprocess, sys, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MYSQL = os.environ.get('MYSQL', r'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe')
UA = 'BAIA-image-importer/1.0'


def sql(query, db='baia'):
    r = subprocess.run([MYSQL, '-h127.0.0.1', '-P3307', '-uroot', '--default-character-set=utf8mb4', '-N', '-B', db], input=query.encode('utf-8'), capture_output=True)
    if r.returncode:
        sys.exit('Erreur MySQL : ' + r.stderr.decode('utf-8', 'replace')[:300])
    return r.stdout.decode('utf-8').strip().split('\n') if r.stdout.strip() else []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--host', default='marionnaud', help='morceau de l\'adresse des images à télécharger')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--delay', type=float, default=0.7)
    ap.add_argument('--max-side', type=int, default=1200)
    ap.add_argument('--dest', default=os.path.join(ROOT, 'backend', 'public', 'uploads', 'products'))
    ap.add_argument('--apply', action='store_true', help='remplace les liens dans la base locale par les copies locales')
    ap.add_argument('--resume', action='store_true')
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    os.makedirs(a.dest, exist_ok=True)
    try:
        from PIL import Image
    except ImportError:
        Image = None
        print('Pillow absent : les images seront copiées telles quelles (pip install pillow pour les réduire).')

    rows = sql(f"SELECT i.id, p.sku, i.sort_order, i.url FROM product_images i JOIN products p ON p.id = i.product_id WHERE i.url LIKE '%{a.host}%' ORDER BY i.id")
    todo = [r.split('\t') for r in rows]
    if a.limit:
        todo = todo[:a.limit]
    print(f'{len(todo)} image(s) à télécharger depuis « {a.host} »')
    ok = skipped = failed = denied_in_row = 0
    updates = []
    for n, (iid, sku, order, url) in enumerate(todo, 1):
        name = f"{sku}{'' if int(order) == 0 else '_' + str(int(order) + 1)}"
        target = os.path.join(a.dest, name + '.jpg' if Image else name + os.path.splitext(url.split('?')[0])[1].lower())
        rel = '/uploads/products/' + os.path.basename(target)
        if os.path.exists(target) and os.path.getsize(target) > 1024:
            skipped += 1
            updates.append((iid, rel))
            continue
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
                ctype = r.headers.get('content-type', '')
            if not ctype.startswith('image/') or len(data) < 1024:
                raise ValueError('contenu inattendu : ' + ctype)
            if Image:
                im = Image.open(io.BytesIO(data))
                if im.mode in ('RGBA', 'LA', 'P'):
                    bg = Image.new('RGB', im.size, (255, 255, 255))
                    im = im.convert('RGBA')
                    bg.paste(im, mask=im.split()[-1])
                    im = bg
                else:
                    im = im.convert('RGB')
                im.thumbnail((a.max_side, a.max_side))
                im.save(target, 'JPEG', quality=85, optimize=True)
            else:
                open(target, 'wb').write(data)
            ok += 1
            denied_in_row = 0
            updates.append((iid, rel))
        except urllib.error.HTTPError as e:
            failed += 1
            if e.code in (401, 403, 429):
                denied_in_row += 1
                if denied_in_row >= 5:
                    print(f'\nARRÊT : le serveur refuse les téléchargements automatiques (HTTP {e.code}) 5 fois de suite.')
                    print('Le script ne contourne pas cette protection. Demandez une autorisation / un accès aux images au propriétaire, ou utilisez vos propres photos.')
                    break
            else:
                denied_in_row = 0
        except Exception as e:  # réseau, image illisible…
            failed += 1
        if n % 25 == 0:
            print(f'  {n}/{len(todo)} · téléchargées {ok} · déjà là {skipped} · échecs {failed}')
        time.sleep(a.delay)
    print(f'Terminé : {ok} téléchargée(s), {skipped} déjà présente(s), {failed} échec(s).')
    if a.apply and updates:
        for i in range(0, len(updates), 500):
            chunk = updates[i:i + 500]
            q = 'UPDATE product_images SET url = CASE id ' + ' '.join(f"WHEN {iid} THEN '{rel}'" for iid, rel in chunk) + ' END WHERE id IN (' + ','.join(str(iid) for iid, _ in chunk) + ');'
            sql(q)
        print(f'Base locale mise à jour : {len(updates)} lien(s) remplacé(s) par les copies locales.')
    elif updates:
        print('(essai : la base n\'a pas été modifiée ; ajoutez --apply pour remplacer les liens)')


if __name__ == '__main__':
    main()
