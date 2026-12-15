# Security

## Authentication and sessions

| Control | Implementation |
| --- | --- |
| Password hashing | Argon2id (19 MiB memory, t=2, p=1 — OWASP minimum), policy 12–128 chars with upper, lower, digit; may not contain the email name |
| Access token | HS256 JWT (issuer/audience checked), 15 min, `HttpOnly; SameSite=Strict` cookie `vellum_at` |
| Refresh token | Opaque random value, stored only as SHA-256 in `Session`; `HttpOnly; SameSite=Strict` cookie scoped to `/api/v1/auth`; rotated on every refresh |
| Reuse detection | A rotated refresh token presented again (after a 30 s concurrency grace) revokes the whole session and is audited |
| Brute force | 5 failed logins → 15 min lock; timing equalised with a dummy hash for unknown users; route rate limits (stricter on auth endpoints) |
| Email tokens | Single-use, hashed, purpose-scoped, short-lived; delivered in the URL **fragment** (never sent to servers or in `Referer`) and posted in the body |
| Enumeration | Register, forgot-password and resend-verification respond identically whether or not an account exists |
| Session management | Users list and revoke sessions; password change/reset and deactivation revoke sessions |

## CSRF and browser protections

- Signed double-submit token: `GET /auth/csrf` sets `vellum_csrf` and returns the token; every unsafe request must send it in `x-csrf-token`. Combined with `SameSite=Strict` cookies and an exact-origin CORS policy (only `FRONTEND_URL`, credentials allowed).
- API: Helmet (HSTS in production, `nosniff`, `frame-ancestors 'none'`, CORP same-site), 100 KB JSON body limit.
- Frontend: nonce-based CSP per request (`script-src 'nonce-…' 'strict-dynamic'`, no inline scripts), `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, restrictive `Permissions-Policy`.

## Application-layer payload encryption

On top of TLS, the browser and API encrypt JSON payloads so request and response bodies are not readable in the browser's network tools, proxies that terminate TLS, or logs that capture bodies.

- **Key agreement.** The browser creates an ephemeral ECDH P-256 key pair and calls `POST /secure/handshake`. Both sides derive a 256-bit AES-GCM key with HKDF-SHA256 (random salt, info `vellum-payload-v1`). In the browser every key is created **non-extractable**, so page scripts can use it but cannot read it.
- **Stateless server.** The API does not store keys. It returns `keyToken`: the session key and its expiry (12 h), wrapped with AES-256-GCM under a key derived from `JWT_ACCESS_SECRET`. The browser sends it back in `X-Enc-Key`. Forged or expired tokens return `400 ENCRYPTION_KEY_INVALID`, and the client re-handshakes once.
- **What is sealed.**
  - JSON bodies become `{ v, iv, ct }`.
  - Query strings collapse into `?_e=<iv>.<ct>`.
  - JSON responses (errors included) come back sealed with `X-Enc: 1` and `Cache-Control: no-store`.
  - Each message is bound as AAD to `METHOD path direction`, so ciphertext cannot be replayed against another endpoint or reflected as a response.
  - Once a key is presented, plaintext JSON is refused.
- **Not sealed.** File bytes in multipart uploads and file downloads or previews; they are protected by TLS only.
- **Opt-in per request.** Clients without `X-Enc-Key` (Swagger, curl, integration tests) still use plain JSON. Set `PAYLOAD_ENCRYPTION=false` (API) or `NEXT_PUBLIC_PAYLOAD_ENCRYPTION=off` (web) to disable it.
- **Limits.** This hides traffic from casual inspection and from intermediaries, but it does not protect against code running in the page itself: the browser must hold the key to use it. TLS and the CSP remain the primary controls.

## Authorization

- RBAC: permissions → roles → users. Every endpoint declares required permissions; resource checks (document owner/share/visibility) run in services.
- Privilege escalation prevention: nobody can grant a role or permission they do not hold; users cannot edit their own role; the last active administrator cannot be demoted, deactivated or deleted; built-in roles cannot be renamed or deleted.
- The UI hides what a user cannot do, but the API enforces everything independently (covered by integration and E2E tests).

## Uploads

Allow-listed types only (PDF, PNG/JPEG/WebP, TXT/MD/CSV, DOCX/XLSX/PPTX); size limits (25 MB documents, 2 MB avatars); content must match the extension (magic bytes, OOXML structure; macro-enabled Office content rejected); random server-side names outside any web root; optional ClamAV scanning that fails closed when configured. Previews are served with a sandboxing CSP.

## OWASP Top 10 mapping (summary)

A01 access control (guards + service checks, UUIDs, 404 on probes) · A02 crypto (Argon2id, hashed tokens, secure cookies) · A03 injection (Prisma parameterisation; raw SQL only with bound parameters; output escaping by React) · A04 insecure design (rate limits, lockout, single-use tokens) · A05 misconfiguration (validated env, production checks for secrets/cookies, Swagger off in prod by default) · A06 vulnerable components (`pnpm audit`, pinned lockfile) · A07 auth failures (see above) · A08 integrity (lockfile, no runtime code loading) · A09 logging (structured logs with request ids, audit trail, no secrets logged) · A10 SSRF (no server-side fetching of user-supplied URLs).

## Operational notes

- Rotate `JWT_ACCESS_SECRET` to invalidate all access tokens (refresh tokens remain valid and mint new ones).
- Keep `STORAGE_DIR` on a private volume with backups; it is the only copy of uploaded files.
- Report vulnerabilities privately to the maintainers; do not open public issues.
