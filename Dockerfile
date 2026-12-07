# syntax=docker/dockerfile:1

# ==============================================================================
# VZ Journal — OJS 3.6.0.0 on FrankenPHP (Cloudflare Containers Scale-to-Zero)
# ==============================================================================
FROM dunglas/frankenphp:1-php8.3-alpine AS base

# Install PHP extensions required by OJS 3.6.0.0 (`check-platform-reqs` compliant)
RUN apk add --no-cache git unzip tar libxslt && \
    install-php-extensions \
    bcmath \
    exif \
    fileinfo \
    ftp \
    gd \
    intl \
    mysqli \
    opcache \
    pdo_mysql \
    xsl \
    zip

# Tune PHP & OPcache for Cloudflare Containers `basic` instance (1 GiB RAM)
RUN { \
    echo 'memory_limit=384M'; \
    echo 'upload_max_filesize=64M'; \
    echo 'post_max_size=68M'; \
    echo 'max_execution_time=120'; \
    echo 'expose_php=Off'; \
    echo 'display_errors=Off'; \
    echo 'log_errors=On'; \
    echo 'error_log=/dev/stderr'; \
    echo 'opcache.enable=1'; \
    echo 'opcache.memory_consumption=96'; \
    echo 'opcache.interned_strings_buffer=16'; \
    echo 'opcache.max_accelerated_files=32531'; \
    echo 'opcache.validate_timestamps=0'; \
    echo 'opcache.save_comments=1'; \
    } > /usr/local/etc/php/conf.d/99-vzjournal-ojs.ini

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app/ojs

# Copy OJS 3.6 source (ensure `npm run ojs:submodules` was run prior to container build)
COPY ojs/ /app/ojs/

# Install Composer vendor packages in lib/pkp & active plugins when composer.json is present
RUN if [ -f /app/ojs/lib/pkp/composer.json ]; then \
      composer --working-dir=/app/ojs/lib/pkp install --no-dev --no-interaction --prefer-dist --optimize-autoloader; \
    fi && \
    if [ -f /app/ojs/plugins/generic/citationStyleLanguage/composer.json ]; then \
      composer --working-dir=/app/ojs/plugins/generic/citationStyleLanguage install --no-dev --no-interaction --prefer-dist --optimize-autoloader; \
    fi && \
    rm -f /usr/bin/composer

COPY Caddyfile /etc/caddy/Caddyfile

# Prepare writable ephemeral cache & scratch directories inside container
RUN mkdir -p /app/ojs/cache/opcache /app/ojs/cache/t_compile /app/ojs/cache/t_cache \
    /app/ojs/cache/t_config /app/ojs/public /tmp/vzr2-cache /tmp/ojs-sessions && \
    chmod -R 0775 /app/ojs/cache /app/ojs/public /tmp/vzr2-cache /tmp/ojs-sessions

ENV SERVER_NAME=:8080
ENV CF_BINDINGS_MODE=gateway
ENV CF_BINDINGS_GATEWAY_URL=http://cf-bindings.internal

EXPOSE 8080

CMD ["frankenphp", "run", "--config", "/etc/caddy/Caddyfile"]
