# Deployment

## Topology

```
browser ──HTTPS──▶ app.example.com (Next.js, :3000)
        └─HTTPS──▶ api.example.com (NestJS, :3001) ──▶ PostgreSQL (private network)
                                                  └──▶ STORAGE_DIR (private volume), SMTP, optional clamd
```

Serve the frontend and API from the **same site** (e.g. `app.example.com` and `api.example.com`) so `SameSite=Strict` cookies work. Terminate TLS at a reverse proxy and set `TRUST_PROXY=1` so client IPs and rate limits are correct.

## Production configuration

API (`apps/backend/.env.production` or real environment variables — never commit them):

| Variable | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | `https://app.example.com` (the only CORS origin) |
| `DATABASE_URL` | least-privilege role, `sslmode=require` when the DB is remote |
| `JWT_ACCESS_SECRET` | ≥ 32 random characters (startup refuses shorter values) |
| `COOKIE_SECURE` / `COOKIE_DOMAIN` | `true` / `.example.com` |
| `MAIL_TRANSPORT` + `SMTP_*` | `smtp` with real credentials (the outbox transport is refused in production) |
| `STORAGE_DIR` | path on a persistent, backed-up private volume |
| `CLAMAV_HOST` | recommended: a clamd sidecar so uploads are scanned |
| `SWAGGER_ENABLED` | defaults to `false` in production; set `true` only if docs must be exposed |

Frontend: `NEXT_PUBLIC_API_URL=https://api.example.com/api/v1` **at build time** (it is inlined).

## Build and run

```bash
pnpm install --frozen-lockfile
pnpm build                      # shared + API (dist/) + frontend (.next/standalone)
pnpm db:migrate                 # prisma migrate deploy — run on every release before starting
pnpm db:seed                    # first deployment only (creates permissions, roles, first admin)
node apps/backend/dist/main.js  # API on 3001
pnpm --filter @vellum/frontend start   # frontend on 3000
```

### Docker

`docker/docker-compose.yml` runs PostgreSQL alone (default) or the full stack with `--profile app`, using `docker/backend.Dockerfile` (runs `migrate deploy` then the API as a non-root user) and `docker/frontend.Dockerfile` (Next.js standalone, non-root). Ports bind to `127.0.0.1` only; put a TLS reverse proxy in front. These images were written for this repository but not built in the development environment used to create it — build and smoke-test them in your CI before relying on them.

## Health checks

- `GET /api/v1/health/live` — process liveness (no dependencies)
- `GET /api/v1/health` — readiness: database and storage checks; returns 503 when degraded

Use liveness for restarts and readiness for load-balancer membership.

## Logging and monitoring

- The API logs JSON lines in production (`LOG_LEVEL`), one access log per request with method, path, status, duration and `requestId`; the same id is returned in error bodies and the `x-request-id` header. Ship stdout to your log platform (Loki, CloudWatch, Datadog…).
- Never enable body logging: requests carry passwords and tokens.
- Alert on: readiness failures, 5xx rate, p95 latency, `AUTH_LOCKED` and refresh-token-reuse audit events, disk usage of `STORAGE_DIR`, DB connection saturation.
- The `ActivityLog` table is the audit trail; retain and back it up per your compliance needs.

## Backups

Back up PostgreSQL (e.g. nightly `pg_dump` plus WAL archiving) and `STORAGE_DIR` together — documents reference files by storage key.

## Known upstream notice

With Prisma 7's driver adapter, nested writes can trigger `pg`'s "client.query() when the client is already executing a query" deprecation warning. It comes from Prisma's query interpreter, is harmless on `pg` 8, and should be resolved upstream before `pg` 9.
