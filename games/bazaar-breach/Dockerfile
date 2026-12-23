FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293 AS builder

# Build as the unprivileged 'node' user so npm install scripts never run as root.
WORKDIR /build
RUN chown node:node /build
USER node

COPY --chown=node:node package*.json ./
RUN npm ci

COPY --chown=node:node . .
RUN npm run build

# Compress the big model files once, at build time, so phones download less.
RUN find dist -type f \( -name '*.bin' -o -name '*.gltf' -o -name '*.anim' -o -name '*.json' -o -name '*.js' -o -name '*.css' -o -name '*.html' \) -exec gzip -9 -k {} +

FROM nginx:alpine@sha256:582c496ccf79d8aa6f8203a79d32aaf7ffd8b13362c60a701a2f9ac64886c93d

# Minimal server config. Listens on an unprivileged port so the whole nginx
# process tree can run as the non-root 'nginx' user (uid 101). The config is
# owned by root and read-only to everyone else. gzip_static serves the files
# compressed in the build stage.
RUN rm -f /etc/nginx/conf.d/default.conf && \
    sed -i '/^user /d' /etc/nginx/nginx.conf && \
    printf 'server {\n    listen 8080;\n    server_name localhost;\n    port_in_redirect off;\n    root /usr/share/nginx/html;\n    index index.html;\n    gzip_static on;\n    gzip_http_version 1.0;\n    gzip_proxied any;\n    gzip_vary on;\n    location / { try_files $uri $uri/ =404; }\n    add_header X-Content-Type-Options nosniff;\n    add_header X-Frame-Options SAMEORIGIN;\n}\n' > /etc/nginx/conf.d/default.conf && \
    chown root:root /etc/nginx/nginx.conf /etc/nginx/conf.d/default.conf && \
    chmod 0644 /etc/nginx/nginx.conf /etc/nginx/conf.d/default.conf

# Copy built static files
COPY --from=builder /build/dist /usr/share/nginx/html

# Served files are owned by root and read-only (files 0444, dirs 0555), so the
# nginx user can read them but never modify them.
RUN chown -R root:root /usr/share/nginx/html && \
    find /usr/share/nginx/html -type d -exec chmod 0555 {} + && \
    find /usr/share/nginx/html -type f -exec chmod 0444 {} +

USER nginx

EXPOSE 8080
