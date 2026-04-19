FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293 AS builder

WORKDIR /build

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:alpine@sha256:582c496ccf79d8aa6f8203a79d32aaf7ffd8b13362c60a701a2f9ac64886c93d

# Remove default nginx config to prevent info disclosure via default page
RUN rm -f /etc/nginx/conf.d/default.conf && printf 'server {\n    listen 80;\n    server_name localhost;\n    root /usr/share/nginx/html;\n    index index.html;\n    location / { try_files $uri $uri/ =404; }\n    add_header X-Content-Type-Options nosniff;\n    add_header X-Frame-Options SAMEORIGIN;\n}\n' > /etc/nginx/conf.d/default.conf

# Copy built static files with restricted permissions
COPY --from=builder --chown=nginx:nginx /build/dist /usr/share/nginx/html

# Drop root: nginx master process must stay root to bind port 80,
# but worker processes run as the 'nginx' user (uid 101) by default
# in the official image. We only need to ensure files are not world-writable.
RUN find /usr/share/nginx/html -type f -exec chmod 644 {} \; && \
    find /usr/share/nginx/html -type d -exec chmod 755 {} \;

EXPOSE 80
