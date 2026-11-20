# syntax=docker/dockerfile:1
#
# Kardox web image: builds the Vite SPA, then serves the static bundle with nginx
# and reverse-proxies /api to the API container.
#
# Build context MUST be the repository root (see docker-compose.yml) because this
# is an npm workspaces monorepo.
#
#   docker build -f apps/web/Dockerfile -t kardox-web .

# ---------------------------------------------------------------------------
# Stage 1 — build the static bundle
# ---------------------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/web/package.json                ./apps/web/package.json
COPY apps/api/package.json                ./apps/api/package.json
COPY packages/shared-types/package.json    ./packages/shared-types/package.json
COPY packages/financial-engine/package.json ./packages/financial-engine/package.json
COPY packages/scenario-engine/package.json  ./packages/scenario-engine/package.json
COPY packages/validation/package.json      ./packages/validation/package.json

RUN npm ci

COPY packages/shared-types ./packages/shared-types
COPY apps/web ./apps/web

# VITE_API_URL is intentionally left unset. The client then calls the relative
# path /api/v1 (see src/lib/api.ts), which nginx proxies to the api service — so
# the browser sees same-origin requests and CORS never comes into play.
ENV VITE_API_URL=""
RUN npm run build --workspace @afi/web

# ---------------------------------------------------------------------------
# Stage 2 — runtime (static files + reverse proxy)
# ---------------------------------------------------------------------------
FROM nginx:1.27-alpine AS runtime

# The official nginx image runs envsubst over /etc/nginx/templates/*.template at
# start-up and writes the result to /etc/nginx/conf.d/. API_UPSTREAM is where
# /api/ is proxied: the Compose service name by default, overridden on Railway
# (api.railway.internal:4000).
ENV API_UPSTREAM=api:4000
COPY apps/web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
