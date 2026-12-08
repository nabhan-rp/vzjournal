# syntax=docker/dockerfile:1

# ==============================================================================
# Stage 1: Build OJS 3.6.0.0 Frontend & Editorial Vue Assets
# (Skipped gracefully if ojs/lib/pkp submodules were not checked out yet)
# ==============================================================================
FROM node:22-alpine AS ojs-assets

WORKDIR /build/ojs
COPY ojs/ /build/ojs/

ENV CYPRESS_INSTALL_BINARY=0
ENV HUSKY=0

RUN if [ -f /build/ojs/lib/pkp/includes/bootstrap.php ] && [ -f /build/ojs/package.json ]; then \
      npm ci --ignore-scripts && \
      npm run postinstall && \
      npm run build && \
      rm -rf /build/ojs/node_modules /build/ojs/plugins/themes/eidos/node_modules; \
    else \
      echo "Skipping OJS Vite asset build: submodules not present in build context."; \
    fi

# ==============================================================================
# Stage 2: VZ Journal — OJS 3.6.0.0 on FrankenPHP (Cloudflare Containers)
# ==============================================================================
FROM dunglas/frankenphp:1-php8.3-alpine AS base

# Install PHP extensions required by OJS 3.6.0.0 (`check-platform-reqs` compliant)
RUN apk add --no-cache git unzip tar libxslt ca-certificates && \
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

# Copy OJS 3.6 source + compiled frontend/editorial JS & CSS assets from Stage 1
COPY --from=ojs-assets /build/ojs/ /app/ojs/

# Install Composer vendor packages in lib/pkp & any active OJS plugins with composer.json
RUN if [ -f /app/ojs/lib/pkp/composer.json ]; then \
      composer --working-dir=/app/ojs/lib/pkp install --no-dev --no-interaction --prefer-dist --optimize-autoloader; \
    fi && \
    for cfile in /app/ojs/plugins/*/*/composer.json /app/ojs/plugins/*/*/classes/*/composer.json; do \
      if [ -f "$cfile" ]; then \
        composer --working-dir="$(dirname "$cfile")" install --no-dev --no-interaction --prefer-dist --optimize-autoloader || true; \
      fi; \
    done && \
    rm -f /usr/bin/composer

COPY Caddyfile /etc/caddy/Caddyfile

# Zero-secret sendmail shim for OJS 3.6 -> ResourceGateway -> Brevo API
RUN printf '#!/bin/sh\nexec /usr/local/bin/php /app/ojs/serverless/sendmail-bridge.php "$@"\n' > /usr/local/bin/vz-sendmail && \
    chmod 0755 /usr/local/bin/vz-sendmail

# Prepare writable ephemeral cache & scratch directories inside container
RUN mkdir -p /app/ojs/cache/opcache /app/ojs/cache/t_compile /app/ojs/cache/t_cache \
    /app/ojs/cache/t_config /app/ojs/public /tmp/vzr2-cache /tmp/ojs-sessions && \
    chmod -R 0775 /app/ojs/cache /app/ojs/public /tmp/vzr2-cache /tmp/ojs-sessions

ENV SERVER_NAME=:8080
ENV CF_BINDINGS_MODE=gateway
ENV CF_BINDINGS_GATEWAY_URL=http://cf-bindings.internal

EXPOSE 8080

CMD ["frankenphp", "run", "--config", "/etc/caddy/Caddyfile"]
