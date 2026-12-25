FROM php:8.2-cli-alpine
RUN apk add --no-cache libpq && apk add --no-cache --virtual .build $PHPIZE_DEPS postgresql-dev && docker-php-ext-install -j2 pcntl pdo_pgsql && apk del .build
WORKDIR /app
USER www-data
CMD ["php","artisan","queue:work","redis","--queue=scholink-warm","--sleep=2","--tries=3","--timeout=60","--no-interaction","-v"]
