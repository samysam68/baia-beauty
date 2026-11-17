#!/usr/bin/env bash
# =====================================================================================
#  BAÏA BEAUTY — installation d'un serveur de TEST (Ubuntu 22.04 / 24.04, serveur vierge)
#
#  Usage (en root, depuis le dossier décompressé) :
#     sudo DOMAIN=test.mondomaine.com ADMIN_EMAIL=moi@mail.com bash deploy/setup-server.sh
#
#  Ce que fait le script : PHP 8.4 + MySQL + Node 20 + Caddy (HTTPS automatique) + Mercure,
#  importe le catalogue, génère des mots de passe forts, crée le compte superadmin,
#  protège le site par un mot de passe (accès réservé au client de test) et démarre tout.
#  Il peut être relancé sans danger (mises à jour du code).
# =====================================================================================
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "Lancez ce script en root : sudo bash deploy/setup-server.sh"; exit 1; }
: "${DOMAIN:?Indiquez le domaine : DOMAIN=test.mondomaine.com}"
: "${ADMIN_EMAIL:?Indiquez votre e-mail de connexion admin : ADMIN_EMAIL=moi@mail.com}"

APP=/var/www/baia
SRC="$(cd "$(dirname "$0")/.." && pwd)"
CRED=/root/baia-identifiants.txt
export DEBIAN_FRONTEND=noninteractive
rnd() { openssl rand -hex "$1"; }

echo "==> 1/9  Paquets système"
apt-get update -y
apt-get install -y ca-certificates curl gnupg unzip ufw openssl software-properties-common debian-keyring debian-archive-keyring apt-transport-https
add-apt-repository -y ppa:ondrej/php
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y
apt-get install -y php8.4-fpm php8.4-cli php8.4-mysql php8.4-xml php8.4-mbstring php8.4-intl php8.4-curl php8.4-gd php8.4-zip mysql-server nodejs caddy

echo "==> 2/9  Copie de l'application dans $APP"
mkdir -p "$APP"
if [ "$SRC" != "$APP" ]; then cp -a "$SRC/." "$APP/"; fi

echo "==> 3/9  PHP (production)"
cat > /etc/php/8.4/fpm/conf.d/99-baia.ini <<'INI'
expose_php = Off
upload_max_filesize = 12M
post_max_size = 14M
memory_limit = 256M
opcache.enable = 1
opcache.validate_timestamps = 0
session.cookie_httponly = 1
INI
cp /etc/php/8.4/fpm/conf.d/99-baia.ini /etc/php/8.4/cli/conf.d/99-baia.ini
sed -i 's/^opcache.validate_timestamps.*/opcache.validate_timestamps = 1/' /etc/php/8.4/cli/conf.d/99-baia.ini
systemctl restart php8.4-fpm

echo "==> 4/9  Base de données MySQL"
systemctl enable --now mysql
mkdir -p /etc/baia
if [ ! -f /etc/baia/db.pass ]; then rnd 16 > /etc/baia/db.pass; chmod 600 /etc/baia/db.pass; fi
DBPASS="$(cat /etc/baia/db.pass)"
mysql <<SQL
CREATE DATABASE IF NOT EXISTS baia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'baia'@'localhost' IDENTIFIED BY '$DBPASS';
ALTER USER 'baia'@'localhost' IDENTIFIED BY '$DBPASS';
GRANT ALL PRIVILEGES ON baia.* TO 'baia'@'localhost';
FLUSH PRIVILEGES;
SQL
if ! mysql baia -e "SELECT 1 FROM products LIMIT 1" >/dev/null 2>&1; then
  echo "    import du catalogue (1 000 produits)…"
  mysql baia < "$APP/deploy/baia-data.sql"
fi
mysql baia -e "REPLACE INTO settings (setting_key, setting_value) VALUES ('siteUrl', 'https://$DOMAIN')"

echo "==> 5/9  Secrets et configuration"
if [ ! -f "$APP/backend/.env.local" ]; then
  MERC="$(rnd 32)"; RT="$(rnd 32)"
  CORS="^https://$(echo "$DOMAIN" | sed 's/\./\\./g')\$"
  cat > "$APP/backend/.env.local" <<ENV
APP_ENV=prod
APP_SECRET=$(rnd 32)
DATABASE_URL="mysql://baia:${DBPASS}@127.0.0.1:3306/baia?serverVersion=8.0.36&charset=utf8mb4"
CORS_ALLOW_ORIGIN='${CORS}'
SITE_URL=https://${DOMAIN}
DEFAULT_URI=https://${DOMAIN}
MERCURE_URL=http://127.0.0.1:3000/.well-known/mercure
MERCURE_PUBLIC_URL=/.well-known/mercure
MERCURE_JWT_SECRET=${MERC}
MERCURE_JWT_ISSUER=https://${DOMAIN}
REALTIME_URL=http://127.0.0.1:3001
REALTIME_SECRET=${RT}
SMS_ECHO_OTP=0
ENV
  cat > /etc/baia/realtime.env <<ENV
REALTIME_SECRET=${RT}
ALLOWED_ORIGINS=^https://$(echo "$DOMAIN" | sed 's/\./\\./g')\$
MERCURE_PUBLISHER_JWT_KEY=${MERC}
MERCURE_SUBSCRIBER_JWT_KEY=${MERC}
MERCURE_EXTRA_DIRECTIVES=cors_origins https://${DOMAIN}
ENV
  chmod 600 "$APP/backend/.env.local" /etc/baia/realtime.env
fi
# Vercel : autoriser l'origine du site (Socket.io + Mercure en direct depuis le navigateur) et fixer l'adresse publique
if [ -n "${VERCEL_ORIGIN:-}" ]; then
  VO_RE="^$(echo "$VERCEL_ORIGIN" | sed 's/[.]/\\./g')\$"
  sed -i "s|^ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=${VO_RE}|; s|^MERCURE_EXTRA_DIRECTIVES=.*|MERCURE_EXTRA_DIRECTIVES=cors_origins ${VERCEL_ORIGIN}|" /etc/baia/realtime.env
  sed -i "s|^SITE_URL=.*|SITE_URL=${VERCEL_ORIGIN}|; s|^DEFAULT_URI=.*|DEFAULT_URI=${VERCEL_ORIGIN}|" "$APP/backend/.env.local"
  mysql baia -e "REPLACE INTO settings (setting_key, setting_value) VALUES ('siteUrl', '${VERCEL_ORIGIN}')"
fi
chown -R www-data:www-data "$APP/backend/var" "$APP/backend/public/uploads" 2>/dev/null || { mkdir -p "$APP/backend/var" "$APP/backend/public/uploads"; chown -R www-data:www-data "$APP/backend/var" "$APP/backend/public/uploads"; }
chown root:www-data "$APP/backend/.env.local"; chmod 640 "$APP/backend/.env.local"
( cd "$APP/backend" && sudo -u www-data php bin/console cache:clear --env=prod --no-warmup && sudo -u www-data php bin/console cache:warmup --env=prod )

echo "==> 6/9  Compte superadmin"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
if [ -z "$ADMIN_PASSWORD" ]; then
  for _ in 1 2 3 4 5; do
    ADMIN_PASSWORD="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 14)Zk7!"
    if ( cd "$APP/backend" && sudo -u www-data php bin/console app:create-admin "$ADMIN_EMAIL" "$ADMIN_PASSWORD" --name="Super Admin" --role=superadmin ) >/dev/null 2>&1; then break; fi
  done
else
  ( cd "$APP/backend" && sudo -u www-data php bin/console app:create-admin "$ADMIN_EMAIL" "$ADMIN_PASSWORD" --name="Super Admin" --role=superadmin )
fi

echo "==> 7/9  Temps réel (Socket.io + Mercure)"
( cd "$APP/realtime" && npm install --omit=dev --no-audit --no-fund )
chown -R www-data:www-data "$APP/realtime"
ARCH="$(uname -m)"; case "$ARCH" in aarch64|arm64) MA=arm64;; *) MA=x86_64;; esac
if [ ! -x /usr/local/bin/mercure ]; then
  curl -fsSL "https://github.com/dunglas/mercure/releases/latest/download/mercure_Linux_${MA}.tar.gz" | tar -xz -C /usr/local/bin mercure
  chmod +x /usr/local/bin/mercure
fi
cp "$APP/deploy/baia-socket.service" "$APP/deploy/baia-mercure.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable baia-socket baia-mercure
systemctl restart baia-socket baia-mercure

echo "==> 8/9  Caddy (HTTPS automatique + accès protégé)"
BASIC_USER="${BASIC_USER:-client}"
BASIC_PASS="${BASIC_PASS:-$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | head -c 12)}"
HASH="$(caddy hash-password --plaintext "$BASIC_PASS")"
sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__BASIC_USER__|$BASIC_USER|g" -e "s|__BASIC_HASH__|$HASH|g" "$APP/deploy/Caddyfile" > /etc/caddy/Caddyfile
if [ "${BEHIND_VERCEL:-0}" = 1 ]; then
  # Site servi par Vercel : pas de mot de passe sur le serveur (Vercel ne peut pas le transmettre), IP visiteur via X-Forwarded-For
  sed -i '/basic_auth {/,/^\t}/d' /etc/caddy/Caddyfile
  sed -i 's|__TRUSTED_PROXIES__|servers {\n\t\ttrusted_proxies static 0.0.0.0/0 ::/0\n\t}|' /etc/caddy/Caddyfile
  BASIC_USER="(désactivé : Vercel)"; BASIC_PASS="(désactivé : protégez le site côté Vercel)"
else
  sed -i '/__TRUSTED_PROXIES__/d' /etc/caddy/Caddyfile
fi
systemctl enable caddy
systemctl restart caddy

echo "==> 9/9  Pare-feu"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

umask 077
cat > "$CRED" <<TXT
BAÏA BEAUTY — serveur de test
Site        : https://$DOMAIN
Accès site  : utilisateur « $BASIC_USER » / mot de passe « $BASIC_PASS »   (fenêtre du navigateur à l'ouverture)
Back-office : https://$DOMAIN/admin
Admin       : $ADMIN_EMAIL / $ADMIN_PASSWORD
TXT
echo
echo "==================== TERMINÉ ===================="
cat "$CRED"
echo "(identifiants conservés dans $CRED — à noter puis supprimer)"
