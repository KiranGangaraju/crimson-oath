# Crimson Oath

A secure team workspace: authentication with sessions and RBAC, profiles, document storage with sharing, projects with Kanban task boards, a shared calendar with invitations and RSVPs, an in-app notification centre, API request logs with audit export, user and role administration, and an activity-audited dashboard. API payloads are end-to-end encrypted between the browser and the API (see [Security](docs/security.md)).

The UI uses a dark "Blood moon" battle theme by default, with a light ink-wash variant and four selectable scenes (Profile → Appearance).

| Part | Stack |
| --- | --- |
| `apps/frontend` | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form + Zod |
| `apps/backend` | NestJS 11, Prisma 7, PostgreSQL, Swagger, class-validator |
| `packages/shared` | Constants, types and Zod schemas used by both apps |

**Ports:** the frontend runs only on **3000** and the API only on **3001**. Neither switches ports: if one is busy, startup stops and tells you.

## Requirements

- Node.js ≥ 22.12 and pnpm 10 (`corepack enable`)
- PostgreSQL 16+ — an existing install, or Docker (`docker/docker-compose.yml`)

## Setup

```bash
pnpm install

# 1. Database: either use an existing PostgreSQL, or start one in Docker:
cp docker/.env.example docker/.env        # set POSTGRES_PASSWORD
docker compose -f docker/docker-compose.yml up -d db

# 2. Configuration
cp apps/backend/.env.example apps/backend/.env            # set DATABASE_URL, JWT_ACCESS_SECRET, SEED_ADMIN_*
cp apps/frontend/.env.example apps/frontend/.env.local

# 3. Schema and first administrator
pnpm db:migrate
pnpm db:seed

# 4. Run both apps (frontend http://localhost:3000, API http://localhost:3001/api/v1)
pnpm dev
```

API docs (development): http://localhost:3001/api/docs. In development, emails (verification, reset, invitations) are written as JSON files to `apps/backend/storage/outbox/`.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Checks ports 3000/3001 are free, then starts API and frontend together |
| `pnpm build` | Production builds of shared, API and frontend |
| `pnpm start` | Runs the built API and frontend together on 3000/3001 (run `pnpm build` first) |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript across the workspace |
| `pnpm test` | Unit and integration tests (shared, API incl. PostgreSQL, frontend) |
| `pnpm test:e2e` | Playwright against the real stack on 3000/3001 |
| `pnpm db:migrate` / `pnpm db:seed` | Apply migrations / create permissions, roles, categories and the first admin |
| `pnpm db:demo [--promote "First Last"]` | Development only: loads demo teammates, documents, projects, tasks, events, notifications and API log history; `--promote` makes that active user an Administrator. Skips if already loaded |
| `pnpm audit` | Dependency vulnerability audit (production dependencies) |

### Tests and the test database

API integration tests and E2E tests use `apps/backend/.env.test` (copy `.env.test.example`). Its database name **must end in `_test`**: it is migrated, wiped and re-seeded on every run, and the tooling refuses any other name. E2E needs ports 3000 and 3001 free and installs nothing globally (`pnpm --filter @vellum/frontend exec playwright install chromium` once).

## Documentation

- [Architecture](docs/architecture.md) — structure, data model, request flow, conventions
- [Security](docs/security.md) — authentication, sessions, CSRF, uploads, OWASP controls
- [Deployment](docs/deployment.md) — production build, environment, Docker, health, logging and monitoring
