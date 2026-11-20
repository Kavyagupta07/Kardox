# syntax=docker/dockerfile:1
#
# Kardox API image.
#
# Build context MUST be the repository root (see docker-compose.yml) because this
# is an npm workspaces monorepo: the API imports the @afi/* workspace packages,
# which are resolved through the root node_modules tree.
#
#   docker build -f apps/api/Dockerfile -t kardox-api .

# ---------------------------------------------------------------------------
# Stage 1 — dependencies
# ---------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app

# Copy manifests first, and nothing else. This layer is only invalidated when a
# dependency actually changes, so ordinary source edits don't re-run npm ci.
COPY package.json package-lock.json ./
COPY apps/api/package.json             ./apps/api/package.json
COPY packages/shared-types/package.json  ./packages/shared-types/package.json
COPY packages/financial-engine/package.json ./packages/financial-engine/package.json
COPY packages/scenario-engine/package.json  ./packages/scenario-engine/package.json
COPY packages/validation/package.json    ./packages/validation/package.json

# Full install, dev dependencies included, on purpose:
#   * the API runs through `tsx` (a devDependency), and
#   * each @afi/* package sets its "exports" to raw TypeScript source
#     (./src/index.ts), so there is no compiled JS build to ship.
# See "Runtime model" in the README for the bundling alternative.
RUN npm ci

# ---------------------------------------------------------------------------
# Stage 2 — runtime
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runtime
WORKDIR /app

# Development mode is a deliberate default for Phase 1. The API has no email
# provider yet, so `NODE_ENV=production` would remove the dev-only demo login and
# the returned email-verification token, leaving no way to sign in. Flip this to
# "production" only once real verification email delivery exists.
ENV NODE_ENV=development \
    PORT=4000 \
    DATA_FILE=./data/db.json

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json /app/package-lock.json ./
COPY packages ./packages
COPY apps/api ./apps/api

# Named volume mount point for the JSON store. Only this directory is chowned:
# it is the only path the app writes to, and Docker seeds a fresh volume with the
# ownership of the image directory it replaces. Everything else (node_modules,
# source) is read-only for the process and already world-readable, so chowning the
# whole /app tree would just be a slow, pointless pass over ~50k files.
RUN mkdir -p /app/apps/api/data && chown node:node /app/apps/api/data
USER node

# DATA_FILE is resolved against process.cwd() (see src/config.ts) and
# `npm run --workspace` executes the script with cwd set to the workspace dir,
# so the store lands in /app/apps/api/data. Mount persistent storage there:
# docker-compose.yml declares the `api-data` named volume, and on Railway attach
# a volume at this path. There is deliberately no VOLUME instruction: Railway
# rejects Dockerfiles that use it.

EXPOSE 4000

# Busybox wget is present in alpine; 127.0.0.1 avoids any localhost/IPv6 ambiguity.
# The generous start-period matters on a machine where the first container start is
# slow (cold image layers on a slow disk): without it the API is briefly marked
# unhealthy, and because the web service waits on service_healthy, nginx would never
# start. Normal boot is ~2s; this only ever buys slack for a cold start.
HEALTHCHECK --interval=10s --timeout=3s --start-period=90s --retries=6 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["npm", "run", "start", "--workspace", "@afi/api"]
