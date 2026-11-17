#!/usr/bin/env python3
"""Construit le paquet de déploiement `baia-deploy.zip` (à envoyer sur le serveur de test).

Contenu : backend (sans secrets locaux ni cache), site déjà compilé (backend/public), realtime (sans node_modules),
dossier deploy/ et `deploy/baia-data.sql` = structure complète + catalogue (produits, marques, catégories, textes…),
SANS clients, commandes, comptes du back-office, journaux ni réglages e-mail.

Usage :  python deploy/build_package.py            (depuis la racine du projet, après `npm run build` dans frontend)
"""
import os, re, subprocess, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'deploy', 'baia-deploy.zip')
MYSQLDUMP = os.environ.get('MYSQLDUMP', r'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqldump.exe')
DB = dict(host='127.0.0.1', port='3307', user='root', name='baia')  # base locale de développement
DATA_TABLES = ['brands', 'categories', 'cms_pages', 'editorial_posts', 'faqs', 'hero_slides', 'product_images', 'product_shades',
               'product_sizes', 'products', 'promo_codes', 'samples', 'settings', 'shipping_rates', 'shipping_zones', 'social_posts', 'team_members']


def dump(args):
    cmd = [MYSQLDUMP, f'-h{DB["host"]}', f'-P{DB["port"]}', f'-u{DB["user"]}', '--skip-triggers', '--set-gtid-purged=OFF', '--default-character-set=utf8mb4'] + args
    return subprocess.run(cmd, check=True, capture_output=True).stdout.decode('utf-8')


def build_sql():
    schema = dump(['--no-data', DB['name']])
    data = dump(['--no-create-info', '--complete-insert', DB['name']] + DATA_TABLES)
    sql = '-- BAÏA BEAUTY : structure + catalogue (généré par build_package.py)\nSET FOREIGN_KEY_CHECKS=0;\nSET NAMES utf8mb4;\n' + schema + '\n' + data + '\nSET FOREIGN_KEY_CHECKS=1;\n'
    return re.sub(r'/\*!\d+ DEFINER=[^*]*\*/', '', re.sub(r'DEFINER=`[^`]*`@`[^`]*`', '', sql))


SKIP_DIRS = {'node_modules', 'var', '.git', 'tools', '__pycache__'}
SKIP_FILES = {'.env', '.env.local', '.env.local.php', 'realtime.env', 'mercure.exe', 'MERCURE-LICENSE', 'compose.yaml', 'compose.override.yaml', 'baia-deploy.zip'}


def add_tree(z, src, arc):
    for base, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            if f in SKIP_FILES or f.endswith('.map'):
                continue
            p = os.path.join(base, f)
            z.write(p, os.path.join(arc, os.path.relpath(p, src)).replace('\\', '/'))


def main():
    if not os.path.isfile(os.path.join(ROOT, 'backend', 'public', 'index.html')):
        sys.exit("Site non compilé : lancez `npm run build` dans le dossier frontend.")
    sql = build_sql()
    env_example = open(os.path.join(ROOT, 'deploy', 'env.production.example'), encoding='utf-8').read()
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        add_tree(z, os.path.join(ROOT, 'backend'), 'baia/backend')
        add_tree(z, os.path.join(ROOT, 'realtime'), 'baia/realtime')
        add_tree(z, os.path.join(ROOT, 'deploy'), 'baia/deploy')
        z.writestr('baia/backend/.env', env_example)           # .env assaini (aucun secret local)
        z.writestr('baia/backend/var/.gitkeep', '')
        z.writestr('baia/deploy/baia-data.sql', sql)
    print(f'OK : {OUT}  ({os.path.getsize(OUT) / 1e6:.1f} Mo)  ·  SQL : {len(sql) / 1e3:.0f} Ko')


if __name__ == '__main__':
    main()
