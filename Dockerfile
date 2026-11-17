# BAÏA BEAUTY — image de TEST pour Render (site complet : interface compilée + API Symfony, servi par Apache)
FROM php:8.4-apache
RUN apt-get update && apt-get install -y --no-install-recommends libicu-dev libzip-dev libpng-dev libjpeg-dev libfreetype6-dev unzip ca-certificates \
 && docker-php-ext-configure gd --with-jpeg --with-freetype \
 && docker-php-ext-install -j2 intl zip gd pdo_mysql opcache \
 && a2enmod rewrite headers && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html
COPY backend/ ./
RUN COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --optimize-autoloader --no-scripts --no-interaction \
 && mkdir -p var/cache var/log var/sessions public/uploads && chown -R www-data:www-data var public/uploads
COPY deploy/render/apache.conf /etc/apache2/sites-available/000-default.conf
COPY deploy/render/start.sh /usr/local/bin/start.sh
RUN a2dismod -f deflate >/dev/null 2>&1 || true
RUN echo "ServerName localhost" > /etc/apache2/conf-enabled/baia.conf && echo "KeepAlive Off" >> /etc/apache2/conf-enabled/baia.conf
RUN chmod +x /usr/local/bin/start.sh && printf 'expose_php=Off\nupload_max_filesize=12M\npost_max_size=14M\nmemory_limit=256M\nopcache.enable=1\n' > /usr/local/etc/php/conf.d/99-baia.ini
ENV APP_ENV=prod
CMD ["start.sh"]
