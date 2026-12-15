<div align="center">

# ⚔ Crimson Oath

**A secure team workspace with a battle-anime soul.**
Documents, projects, calendars and notifications in one place, behind role-based access control, with API payloads encrypted between the browser and the server.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![NestJS 11](https://img.shields.io/badge/NestJS-11-e0234e?logo=nestjs&logoColor=white)
![Prisma 7](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16+-336791?logo=postgresql&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&logoColor=white)

![Crimson Oath dashboard, dark theme](docs/screenshots/dark-dashboard.png)

</div>

## What it is

Crimson Oath is a full-stack workspace for small teams. People sign in, upload and share documents, plan work on Kanban boards, schedule events with RSVPs, and get notified when something needs them. Administrators manage people, roles and permissions, and can audit every action and every API call.

Its look is a dark "Blood moon" theme: a red moon, sword slashes, rising embers and condensed battle typography with Japanese accents. A light ink-wash variant and four selectable scenes are included. All artwork is original SVG.

## Features

| Module | What you can do |
| --- | --- |
| **Authentication** | Sign up with email verification, sign in, password reset, session list with remote sign-out, account lockout after repeated failures |
| **Documents** | Upload with progress, in-browser preview, categories, tags, review dates, private / shared / workspace visibility |
| **Projects & tasks** | Projects with owner / editor / viewer roles, Kanban board with drag-and-drop and keyboard moves, list view, task keys like `CRIM-12`, comments, labels, due dates, priorities |
| **Calendar** | Month, week and agenda views, drag to reschedule, invitations with accept / tentative / decline, project-linked events, `.ics` download |
| **Notifications** | In-app inbox with an unread badge, per-type email and in-app preferences, admin announcements |
| **Dashboard** | Workspace stats, upload trends, your open tasks and upcoming events |
| **Administration** | People (invite, deactivate, change role), custom roles with fine-grained permissions, document categories |
| **Audit & API logs** | Activity history of every change, CSV export, a log of every API request with latency charts and a retention setting |
| **Appearance** | Dark / light / system theme, four scenes, a personal wallpaper, collapsible sidebar |

## Screenshots

| | |
| --- | --- |
| ![Kanban board](docs/screenshots/dark-board.png) | ![Projects overview](docs/screenshots/dark-projects.png) |
| **Kanban board**: drag tasks between columns; progress updates live | **Projects**: progress rings, per-status counts and members at a glance |
| ![Calendar month view](docs/screenshots/dark-calendar.png) | ![API request logs](docs/screenshots/dark-logs.png) |
| **Calendar**: month, week and agenda views with RSVPs | **API logs**: every request with status, latency and encryption flag |
| ![Sign in, dark](docs/screenshots/dark-login.png) | ![Sign in, light](docs/screenshots/light-login.png) |
| **Sign in**: dark theme | **Sign in**: light ink-wash theme |
| ![Dashboard, light](docs/screenshots/light-dashboard.png) | ![Calendar, light](docs/screenshots/light-calendar.png) |
| **Dashboard**: light theme | **Calendar**: light theme |

![Kanban board, light theme](docs/screenshots/light-board.png)

## Security

- **Encrypted payloads on top of TLS.** The browser and API agree a key with ECDH P-256 + HKDF, then every JSON request, query string and response is sealed with AES-256-GCM, bound to its method and path. Payloads are unreadable in DevTools, proxies and logs. Keys are non-extractable WebCrypto keys, and the server stays stateless.
- **Sessions:** short-lived JWT access tokens in httpOnly cookies, rotating refresh tokens with reuse detection, CSRF protection on every state-changing request.
- **Passwords:** Argon2id, strength rules, lockout and rate limiting.
- **Uploads:** streamed to disk, extension allow-list, magic-byte content checks, macro rejection, optional ClamAV scan, SHA-256 checksums.
- **Access:** permission-based RBAC enforced by the API; row-level rules for documents, projects and events.

Details: [docs/security.md](docs/security.md).

## Tech stack

| Part | Stack |
| --- | --- |
| `apps/frontend` | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form + Zod |
| `apps/backend` | NestJS 11, Prisma 7, PostgreSQL, Swagger, class-validator |
| `packages/shared` | Constants, types and Zod schemas used by both apps |
| Testing | Jest (unit + PostgreSQL integration), Vitest + Testing Library, Playwright end-to-end |

**Ports:** the frontend runs only on **3000** and the API only on **3001**. Neither switches ports: if one is busy, startup stops and tells you.

## Getting started

### Requirements

- Node.js ≥ 22.12 and pnpm 10 (`corepack enable`)
- PostgreSQL 16+: an existing install, or Docker (`docker/docker-compose.yml`)

### Setup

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

# 4. Optional: demo teammates, projects, events and history to explore
pnpm db:demo

# 5. Run both apps (frontend http://localhost:3000, API http://localhost:3001/api/v1)
pnpm dev
```

Sign in with the `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` you set in `apps/backend/.env`.

API docs (development): http://localhost:3001/api/docs. In development, emails (verification, reset, invitations) are written as JSON files to `apps/backend/storage/outbox/` unless SMTP is configured.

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

- [Architecture](docs/architecture.md): structure, data model, request flow, conventions
- [Security](docs/security.md): authentication, sessions, CSRF, payload encryption, uploads, OWASP controls
- [Deployment](docs/deployment.md): production build, environment, Docker, health, logging and monitoring
