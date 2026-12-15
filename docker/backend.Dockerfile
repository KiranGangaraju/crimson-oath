# syntax=docker/dockerfile:1
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
COPY apps/backend/prisma apps/backend/prisma
COPY apps/backend/prisma.config.ts apps/backend/
RUN pnpm install --frozen-lockfile --filter "@vellum/backend..."
COPY packages/shared packages/shared
COPY apps/backend apps/backend
RUN pnpm --filter @vellum/shared build \
 && pnpm --filter @vellum/backend build \
 && pnpm --filter @vellum/backend deploy --prod --legacy /out \
 && cp -R apps/backend/dist apps/backend/prisma apps/backend/prisma.config.ts /out/

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app && mkdir -p /data/storage && chown app:app /data/storage
COPY --from=build --chown=app:app /out ./
USER app
EXPOSE 3001
# Applies pending migrations, then starts the API.
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && node dist/main.js"]
