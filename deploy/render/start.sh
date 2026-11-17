#!/bin/sh
# Render fournit le port dans $PORT
export PORT="${PORT:-10000}"
sed -i "s/^Listen .*/Listen ${PORT}/" /etc/apache2/ports.conf
cd /var/www/html
# Adresse publique du site (fournie par Render) si SITE_URL n'est pas défini
[ -z "$SITE_URL" ] && [ -n "$RENDER_EXTERNAL_URL" ] && export SITE_URL="$RENDER_EXTERNAL_URL" && export DEFAULT_URI="$RENDER_EXTERNAL_URL"
php bin/console cache:clear --env=prod --no-warmup 2>&1 | tail -2
php bin/console cache:warmup --env=prod 2>&1 | tail -2
chown -R www-data:www-data var public/uploads
exec apache2-foreground
