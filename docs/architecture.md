# Architecture

## Layout

```
apps/backend     NestJS API (port 3001, prefix /api/v1)
apps/frontend    Next.js App Router UI (port 3000)
packages/shared  Constants, response types and Zod schemas shared by both
docker/          PostgreSQL (and optional full stack) for local/prod-like runs
```

The shared package is the single source for permission keys, limits (field lengths, upload sizes, page sizes), file-type allow-lists, error codes and validation rules. The frontend validates with the Zod schemas; the API re-validates every request with class-validator DTOs that use the same limits.

## Backend

One NestJS module per domain: `auth`, `users`, `profiles`, `documents` (with categories), `roles`, `permissions`, `dashboard`, `activity-logs`, `notifications` (mail), `notification-center` (in-app), `projects`, `calendar`, `api-logs`, `security`, `storage`, `database`, `health`, `config`.

Modules added with the workspace release:

- **projects** — `Project`, `ProjectMember` (OWNER/EDITOR/VIEWER), `Task`, `TaskComment`. Endpoints under `/projects` and `/tasks` use GET/POST/PUT/PATCH/DELETE. Row-level access is checked against the caller's project role; non-members get 404 unless they hold `projects.manage`. Tasks are numbered per project (`KEY-n`) and ordered with fractional positions (`PUT /tasks/:id/position`).
- **calendar** — `CalendarEvent`, `EventAttendee` with RSVP. Visibility PRIVATE / ATTENDEES / WORKSPACE. `GET /events/:id/ics` serves RFC 5545 files. Changing an event's time resets RSVPs.
- **notification-center** — `Notification` and `NotificationPreference`. Other modules call `NotificationCenterService.notify()`, which never throws, skips the actor and honours preferences (in-app on, email off by default).
- **api-logs** — middleware records method, path, status, duration, user and whether the encrypted channel was used (never bodies or query values) into `ApiRequestLog` in batches. Retention lives in `AppSetting` and an hourly job purges old rows. `GET /logs/audit/export` streams activity as CSV. Disable with `API_LOGS_ENABLED=false`.
- **security** — payload encryption: `POST /secure/handshake` plus a middleware that decrypts requests and encrypts responses (see security.md).

Request pipeline (in order): request-id + access log middleware → Helmet/CORS/body limits → payload decryption (when an `x-enc-key` header is sent) → API request logging → throttler → `JwtAuthGuard` (opt out with `@Public()`) → `CsrfGuard` (unsafe methods) → `PermissionsGuard` (`@RequirePermissions(...)`) → global `ValidationPipe` (whitelist, forbid unknown, transform) → controller → service → `EnvelopeInterceptor` → `AllExceptionsFilter`.

Responses:

- Success: `{ "data": ... }`, lists `{ "data": [...], "meta": { page, pageSize, total, totalPages } }`
- Errors: `{ "error": { statusCode, code, message, details?: [{ field, message }], requestId } }`

Public identifiers are UUIDs; malformed ids return 404 (not 400) so probing reveals nothing. Lists are paginated server-side (max 100 per page) with whitelisted sort fields.

### Data model (Prisma)

`User` → `Role` → `RolePermission` → `Permission`; `Session` (hashed refresh tokens with rotation lineage); `VerificationToken` (hashed, purpose-scoped, single use); `Document` (owner, optional `Category`, visibility `PRIVATE | SHARED | WORKSPACE`, `DocumentShare` rows); `ActivityLog` (actor, action, entity, metadata, IP). Trigram GIN indexes back search on user email and document title.

Document access rule (`accessibleWhere`): owner, explicit share (`SHARED`), any member with `documents.read` (`WORKSPACE`), or holders of `documents.manage`.

### Files

Uploads stream to a temp file on disk (never buffered in memory), then: size limit → extension allow-list → magic-byte/content signature check (OOXML structure, macro rejection, UTF-8 text check) → optional ClamAV scan → SHA-256 → atomic rename to a server-generated UUID name under `STORAGE_DIR`. Downloads stream with `Content-Disposition` using the stored original name, `nosniff`, `no-store`, and a sandboxing CSP for inline previews.

## Frontend

- `src/app` — routes. `(auth)` pages are public; `(app)` pages share `AppLayout` (session bootstrap + dashboard shell).
- `src/proxy.ts` — per-request nonce CSP and an optimistic redirect to `/login` when no session hint cookie exists. The API remains the authority.
- `src/components/{ui,forms,layout,data-display,feedback,shared}` — reusable building blocks; `src/features/*` — domain screens and their hooks.
- `src/lib/api/client.ts` — `fetch` wrapper: credentials, CSRF header, single-flight token refresh (cross-tab via Web Locks), de-duplicated GETs, XHR uploads with progress.
- `src/hooks/useApiQuery.ts` — small keyed cache with prefix invalidation; list state lives in the URL (`useQueryState`) so views are shareable.
- Forms: React Hook Form + Zod (`useZodForm`), validated on blur and submit, server field errors mapped back onto inputs, duplicate submits blocked, unsaved-changes guard on edit forms.
- Theme: light/dark/system via a class on `<html>` persisted in a cookie (no flash; dark by default); tokens use CSS `light-dark()`. A scene cookie (`vellum_scene`: bloodmoon, inferno, shadow, steel) sets `data-scene` for the illustrated backdrop (`SceneBackdrop`, original SVG artwork). A personal wallpaper can replace it and is kept only in the browser's localStorage. Motion respects `prefers-reduced-motion`, and the backdrop is hidden in forced-colors mode.
- `src/lib/api/secure-channel.ts` — ECDH handshake and AES-GCM sealing of every request and response; `NEXT_PUBLIC_PAYLOAD_ENCRYPTION=off` disables it.

## Conventions

- TypeScript strict everywhere; ESLint with zero warnings; no `console` in app code (Nest logger on the API).
- Dates are stored in UTC (`timezone=UTC` is forced on every DB connection).
- Every state-changing action writes an `ActivityLog` entry; secrets, tokens and passwords are never logged.
