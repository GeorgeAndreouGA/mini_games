FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293 AS deps

# Install as the unprivileged 'node' user so npm scripts never run as root.
WORKDIR /build
RUN chown node:node /build
USER node
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev

FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293

WORKDIR /app
COPY --from=deps /build/node_modules ./node_modules
COPY package.json server.js ./
COPY lib ./lib
COPY games ./games

# Bazaar Breach's match runs on the server, from the game's own code (compose
# passes the game's folder as the "breach" build context).
COPY --from=breach js/sim ./breach/js/sim
COPY --from=breach js/map ./breach/js/map
COPY --from=breach js/net ./breach/js/net
COPY --from=breach package.json ./breach/

# Bright Sparks' quiz rules and built-in packs, shared with its solo play
# (compose passes the game's folder as the "sparks" build context).
COPY --from=sparks js/match.cjs js/packs.cjs ./sparks/js/

# Code is owned by root and read-only to the user that runs it.
RUN chown -R root:root /app && \
    find /app -type d -exec chmod 0555 {} + && \
    find /app -type f -exec chmod 0444 {} +

USER node
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
