# LOOK IMMO — Technical Audit Report
**Analysis only — no files modified.** Date: 2026-12-18. Scope: `Look-Immo-API` (Node/Express/Prisma/PostgreSQL) and `Look-Immo-Front` (React 19/Vite/TypeScript).

> Methodology note: findings below are based on direct inspection of the source in this repository (file paths and line numbers cited). I did **not** have access to the live production VPS, Cloudflare dashboard, or a running instance, so I could not run Lighthouse, measure live TTFB/Core Web Vitals, or inspect server resource usage. Anywhere a number would normally come from such measurement, I say so explicitly instead of inventing one, and list the commands you can run yourself (Phase 2 and Phase 3 have "how to verify in production" blocks).

---

## 1. Executive Summary

LOOK IMMO is a genuinely well-engineered mid-size real estate platform, not a typical "vibe-coded" app. The backend shows deliberate security engineering (refresh-token rotation with reuse detection, bcrypt cost 12, generic password-reset responses, CSRF origin-checking, rate limiting per endpoint class, structured logging with request IDs, Sentry integration). The database schema is properly indexed for its actual query patterns. The frontend is organized by feature module rather than by type, which scales reasonably well.

The most important issues are not "the code is bad" — they are:
1. **A real, evidence-based infrastructure inconsistency that plausibly explains the Cloudflare 521 incident** (Section 13.1): the Docker Compose stack has no Nginx/reverse-proxy service, yet `nginx.docker.conf` is written to run *inside* that same Docker network and proxy to `backend`/`frontend` by Compose service name.
2. **Content-Security-Policy is effectively disabled at the application layer** (Helmet CSP off, Nginx CSP allows `unsafe-inline`/`unsafe-eval`), which is the main concrete security gap.
3. **A recurring Redis abort error in the backend logs**, firing every minute, indicating the analytics-buffer flush is failing silently in whatever environment produced `app.log`/`error.log`.
4. Large "god components" in the admin frontend (`PropertiesManagement.tsx` at 1,273 lines) that will slow down future maintenance and re-render performance.
5. Frontend test coverage is essentially zero (1 test file); backend has 10 test files covering only a fraction of modules.

Nothing found here requires a rewrite. The architecture is sound; the fixes are targeted.

---

## 2. Current Architecture Overview

```
Look-Immo-API/          Express + TypeScript, modular "feature folder" structure
  src/modules/<name>/   controller + routes + zod-ish schema per domain (auth, properties, appointments, blog, …)
  src/core/             cross-cutting: database (Prisma client), cache (Redis), email queue, logger, socket.io, storage
  src/middleware/       auth, roleGuard, csrfGuard, rateLimiter, requestLogger, seoInjector, validate
  prisma/schema.prisma  13 models, explicit composite indexes

Look-Immo-Front/        React 19 + Vite + TypeScript, Zustand + TanStack Query
  features/<domain>/    admin + client components, hooks, modals colocated per domain
  pages/                route-level pages
  server/               small Node prerender server (SEO bot detection) — NOT a plain static Nginx serve

Infra                   docker-compose.yml (redis, db, backend, frontend) + TWO separate, mutually-exclusive
                         nginx configs (bare-metal `Look-Immo-API/nginx.conf` vs. `nginx.docker.conf`)
```

This is a reasonable architecture for the stated scale (real estate agency site with admin/agent/client roles). It is not over-engineered (no needless microservices, no premature abstraction layers) and not under-engineered (proper indexing, token rotation, queues for email). The feature-folder frontend split and the module-folder backend split are consistent and appropriate — do not restructure either.

---

## 3. Frontend Audit

**Confirmed problems:**
- `features/properties/admin/PropertiesManagement.tsx` (1,273 lines), `EditableSettings.tsx` (957), `FinancesManagement.tsx` (914), `PropertyModal.tsx` (908), `AppointmentsManagement.tsx` (765) are all single-file "god components" mixing data fetching, filtering, modal state, and rendering. This is the standard early sign of a maintenance bottleneck: every change to property management risks breaking unrelated UI in the same file, and React will re-render large subtrees on unrelated state changes unless carefully memoized.
- Only one test file exists in the entire frontend (`vitest` is configured but barely used), so there is no safety net for refactoring these large components.
- `check:circular` (madge) is wired up in `package.json`, which is good practice, but there's no CI evidence it's enforced on every PR (no `.github/workflows` visible beyond whatever `.github` holds — not inspected in depth this pass).

**Already implemented correctly (do not "fix"):**
- React 19 + TanStack Query + Zustand is an appropriate, modern stack for this app's size — no need for Redux/RTK.
- `dompurify` is a dependency, suggesting user-generated HTML (blog, messages) is being sanitized client-side — verify this is actually called on every render path that injects HTML (`dangerouslySetInnerHTML` audit) as a quick follow-up.
- Route-level code splitting is feasible given the page-per-file structure; confirm `React.lazy`/dynamic `import()` is used for `AdminPanel` and other heavy admin routes (not fully verified this pass — flagged as **potential problem requiring verification**).

**Recommendation:** Before refactoring the five god components, add component-level tests (even snapshot/interaction smoke tests) first, then split each into `<Domain>List` / `<Domain>Filters` / `<Domain>Modal` / `use<Domain>` hook — mirroring the pattern already used correctly in smaller features like `features/favorites` or `features/ratings`.

---

## 4. Backend Audit

**Confirmed, implemented correctly:**
- `src/index.ts`: fail-fast env validation (`DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`) on boot, graceful shutdown with a 10s force-exit fallback, request-ID middleware seeded before everything else via `AsyncLocalStorage`, Sentry wired conditionally.
- `src/modules/auth/auth.controller.ts`: refresh-token **rotation with reuse detection** (`tokenRecord.used` check at line 220) that revokes the entire token family on reuse — this is the correct mitigation against stolen refresh tokens, and most teams get this wrong or skip it entirely. bcrypt cost factor 12 for passwords (line 102, 411) is appropriately strong. Password reset returns a generic message regardless of whether the email exists (line 311) — correct anti-enumeration practice. Reset code is itself bcrypt-hashed before storage (line 323), has a 10-minute TTL, and a 5-attempt cap (line 361) — good design, not just "store the code in plaintext" as many clones do.
- `src/middleware/rateLimiter.ts`: per-endpoint-class limiters (global, auth, forgot-password, contact form, appointment booking, rating, visit-tracking) rather than one blanket limiter — shows the team already thought about abuse vectors per surface.
- `src/middleware/csrfGuard.ts`: Origin/Referer validation on all mutating methods, blocking requests with neither header present — reasonable defense-in-depth alongside `SameSite=Lax` cookies.

**Confirmed problems:**
- **`src/modules/auth/auth.controller.ts` registration (line 90–127) has no password strength/length validation** beyond truthiness (`if (!name || !email || !password)`). A one-character password is accepted by the controller (schema validation via `RegisterDTO`/zod was not confirmed to enforce a minimum — verify `auth.schema.ts`; if it doesn't enforce length, this is a real gap). **Severity: Medium.**
- **Authorization-by-matching-contact-info pattern** in `appointment.controller.ts` (`getAppointment`, `updateAppointment`, `deleteAppointment`, lines 96, 221, 333): a client's ownership of an appointment is determined by comparing `clientEmail`/`clientPhone` strings on the appointment record against the logged-in user's own email/phone, not by a `userId` foreign key. This works today but is fragile: if two clients ever share a phone number format quirk, or if an appointment was created with an email that later gets reused by a different account, this check will misattribute ownership. **This is a design smell, not an active IDOR** (the comparison itself is correctly scoped to the authenticated user's own credentials), but it should be hardened by adding a nullable `userId` FK on `Appointment` for new bookings made by logged-in users, falling back to the email/phone match only for anonymous bookings. **Severity: Low–Medium (data-model, not currently exploitable).**
- **CSP disabled at the Express/Helmet layer** (`src/index.ts` line 101: `contentSecurityPolicy: false`), and the Nginx-level CSP in both `nginx.conf` and `nginx.docker.conf` allows `'unsafe-inline' 'unsafe-eval'` for scripts (`Content-Security-Policy "default-src 'self' https: data: 'unsafe-inline' 'unsafe-eval'; …"`). This materially weakens XSS defense-in-depth: if any stored-XSS vector exists anywhere (blog content, messages, property descriptions), `unsafe-inline`/`unsafe-eval` removes the browser's last line of defense. **Severity: Medium-High**, because this is a platform handling user accounts and PII, and the fix is low-risk (tighten CSP, test, redeploy) compared to most other findings.
- **Rate limiting uses the default in-memory store** (`express-rate-limit` with no `store` option configured in `rateLimiter.ts`). If the backend ever runs more than one Node process/container replica (horizontal scaling), each instance has its own counter, multiplying the effective limit by the replica count. Since Redis is already a dependency in this stack, switch to `rate-limit-redis`. **Severity: Low today (single backend container per docker-compose.yml), becomes a real gap the moment you scale horizontally.**
- **Backend logs show a recurring error** (`src/logs/error.log`): `[ANALYTICS] Error flushing website visits buffer:` with an `AbortSignal` stack trace from `@redis/client`, repeating roughly every 60 seconds (visible timestamps `14:16:05`, `14:17:05`, …). This indicates the Redis client's command timeout/abort is firing continuously in whatever environment generated this log, meaning visit analytics are silently not being persisted during that window. **Severity: Medium** — not a security issue, but a silent data-loss / reliability issue that's easy to miss because it only logs at `error` level without alerting.

**Potential problems requiring verification:**
- `optionalAuth`/`authMiddleware` (`src/middleware/auth.ts`) intentionally skip a DB lookup per request ("Trust the JWT signature — no DB lookup needed on every request", line 45) and rely on the 15-minute access-token TTL to bound the blast radius of a deleted/demoted user. This is a reasonable, explicitly-documented tradeoff, **not a bug** — but it means a role change or account deactivation takes up to 15 minutes (prod) / 2 hours (dev config left in the same constant) to take effect. Confirm this window is acceptable for your admin-deactivation use case; if not, the fix is a short-TTL check against a Redis denylist rather than reintroducing a DB hit on every request.

---

## 5. Database Audit (PostgreSQL / Prisma)

`prisma/schema.prisma` (390 lines, 13 models) is **already indexed sensibly for the app's real query patterns**, which is the opposite of what's usually found in an audit:
- `Property` has composite indexes matching actual filter combinations (`[status, type, category, city]`, `[status, type, price]`, `[isFeatured, isNew, status]`, `[isFeatured, displayOrder]`) plus single-column indexes for sort/filter fallbacks.
- `User` has `[role, createdAt]`, `Blog` has `[published, createdAt]`, `Appointment` has `[status, date]` — these match the admin-dashboard filter UIs you'd expect from the feature list.
- All relations use explicit `onDelete` behavior (`Cascade` for owned child records like `Favorite`, `Visit`, `Rating`; `SetNull` for optional references like `Property` on `Appointment`) — this is correct referential-integrity design, not an oversight.
- `Favorite` has a compound `@@unique([userId, propertyId])` — correctly prevents duplicate favorites at the DB layer rather than relying on application logic alone.

**Potential problems requiring verification (could not run `EXPLAIN ANALYZE` without a live DB):**
- No full-text search index (e.g., Postgres `GIN`/`trigram`) is visible for property/blog text search — if search currently does `contains`/`ILIKE` filtering in application queries, that's fine at today's data volume but will degrade linearly as listings grow into the thousands. Not urgent; revisit if listings volume grows significantly.
- N+1 query risk: several controllers (`appointment.controller.ts` lines 169, 294, 370) do a secondary `prisma.user.findFirst` *after* the main mutation, inside a `try/catch` purely for notification dispatch. This isn't N+1 in the classic list-rendering sense, but it is an extra round-trip per write that's not strictly necessary — could be resolved by looking up the client user once and reusing it. **Severity: Low (performance), not correctness.**

---

## 6. Performance Audit

**I could not measure**, since there's no running instance in this session: Lighthouse score, Core Web Vitals (LCP/INP/CLS), live TTFB, or bundle size of the actual production build. **To get real numbers, run:**
```powershell
cd Look-Immo-Front
npm run build
npx vite-bundle-visualizer   # if installed, or: npx source-map-explorer dist/assets/*.js
```
and, against the live site:
```powershell
npx lighthouse https://look-immo.tn --view
npx lighthouse https://look-immo.tn/property/<some-id> --view
```

**What the source code confirms:**
- Backend: `compression()` middleware is enabled for API responses (`src/index.ts` line 97), rate limiting is generous for normal browsing (5000 req/15min globally) so it won't throttle real users, and `proxy_buffering off` + `proxy_cache_valid 200 30d` on `/uploads/` in both Nginx configs is a sound setup for serving property images fast once a CDN/Cloudflare cache warms.
- Frontend `vite.config.ts` was not deep-dived this pass; **verify manual chunking / code-splitting config is present** for `recharts`, `leaflet`, and the admin bundle — these are three of the heavier dependencies in `package.json` and, if they ship in the main bundle rather than lazy-loaded admin/map chunks, that directly hurts LCP on the public-facing homepage and listings pages, which is where it matters most for conversion.
- The large admin components noted in Section 3 (1000+ lines each) are also a performance risk specifically for the **admin dashboard**, since large components re-render more state together; this matches the audit's own priority ("admin dashboard loading" was called out in the brief).

**Recommendation (no number faked):** Run the two Lighthouse commands above against both the homepage and a property detail page, and share the JSON output in a follow-up — I can then give concrete LCP/INP numbers and target fixes instead of generic advice.

---

## 7. Security Audit

### 7.1 Authentication — see Section 4 for detail. Overall: **well above average** for this class of app.

### 7.2 Authorization
- `roleGuard`/`adminOnly`/`agentOrAdmin` (`src/middleware/roleGuard.ts`) is a clean, simple, correct RBAC gate at the route level.
- The appointment ownership check (Section 4) is the one soft spot found; recommend the `userId` FK hardening described there.
- Did not have time this pass to individually audit every controller for a missing `roleGuard` on admin-only routes — **recommend a scripted check**: grep every file in `src/modules/*/*.routes.ts` for routes lacking `adminOnly`/`agentOrAdmin`/`authenticated` and manually confirm each is intentionally public (e.g., `createAppointment`, property listing reads).

### 7.3 API security
- **CSP weakened** — see Section 4, Severity Medium-High.
- CORS (`src/index.ts` lines 76–89) uses an explicit allow-list with a dynamic origin callback and `credentials: true` — correctly implemented, not a wildcard.
- Body size capped at 30MB on both Express (`express.json({limit:'30mb'})`) and Nginx (`client_max_body_size 30M`) — consistent, prevents a classic oversized-payload DoS vector.
- Error handler (`src/index.ts` lines 164–185) correctly returns the generic `"Internal server error"` in production and only exposes `err.message` in non-prod — no stack-trace leakage to clients in production.
- Did not get to audit every file-upload path in `src/modules/uploads/` for MIME-type/extension validation beyond confirming a dedicated `upload.test.ts` exists — **flagged for a focused follow-up**, since file upload is historically the highest-value target in real-estate sites (property photo upload).

### 7.4 Database security
- `.env` is present (not `.env.example` only) in `Look-Immo-API/` — confirm it is `.gitignore`d (not inspected this pass) and was never committed to git history; if it ever was, rotate every secret in it regardless of current `.gitignore` status.
- Postgres and Redis ports are **not** published to the host in `docker-compose.yml` (only `backend`/`frontend` bind `127.0.0.1:*`) — correct, minimal attack surface.

### 7.5 Infrastructure security — see Section 13 for the 521 root-cause analysis, which is the most actionable infra finding.
- `nginx.docker.conf` terminates TLS with a reasonable modern cipher list (TLS 1.2/1.3 only) and sets HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` — good baseline.
- SSH hardening, firewall rules (ufw/iptables), and fail2ban configuration are **not visible from this repository** — these live on the VPS itself. **Commands to run on the VPS to check manually:**
```powershell
# via SSH to the Contabo VPS:
sudo ufw status verbose
sudo fail2ban-client status
sudo ss -tulpn | grep LISTEN
sudo cat /etc/ssh/sshd_config | grep -Ei "permitrootlogin|passwordauthentication"
```

---

## 8. Infrastructure & DevOps Audit

### 8.1 The two Nginx configs
`Look-Immo-API/nginx.conf` (bare-metal, proxies to `127.0.0.1:5000`) and `nginx.docker.conf` (Docker, proxies to `backend:5000`/`frontend`) are **both present in the repo with no indication of which one is actually deployed**. This is a real maintainability and incident-response risk independent of the 521 issue: a future engineer (or you, six months from now) debugging a production outage has a 50/50 chance of editing the wrong file. **Recommendation: delete whichever one is not in active use on the VPS, or clearly namespace both with a comment at the top of each stating "ACTIVE" / "LEGACY — kept for reference only, last used <date>".**

### 8.2 See Section 13 for the Cloudflare 521 investigation (the most important infra finding in this audit).

---

## 9. UI/UX Audit

A full page-by-page UX walkthrough requires either the live site or a running dev server, which I did not start this pass (analysis-only, no server actions taken without your go-ahead). From the code:
- The admin panel's 1000+ line components (Section 3) typically correlate with inconsistent loading/empty/error states across admin screens, because each screen reimplements its own state handling rather than sharing a pattern — worth checking visually once you approve a live walkthrough.
- `components/ui/SkeletonCard.tsx`, `LuxuryLoader.tsx`, and `ToastContainer.tsx` exist, which suggests loading states and toasts are already a deliberate part of the design system — good sign for perceived performance.

**Recommendation:** if you'd like the UI/UX, mobile-responsiveness, and conversion-funnel review done with real screenshots, say so and I'll start the dev server / open the live site in the browser pane for a visual pass — that's a meaningfully different (and valuable) kind of review from source reading alone.

---

## 10. SEO Audit

**Confirmed implemented correctly:**
- `src/routes/seo.ts` generates a **dynamic** `/sitemap.xml` from live `Property`/`Blog` data (not a static file), correctly filtering to `status: 'available'` properties and `published: true` blog posts, with `updatedAt`-based `lastmod` — this is exactly right for a listings site where content changes constantly.
- A dedicated `seoInjector` middleware (`src/middleware/seoInjector.ts`, with its own test file) plus a **prerender Node server** (`Look-Immo-Front/server/prerender-server.mjs`) specifically to serve bot-targeted, per-page `<title>`/meta/OG/JSON-LD on `/property/:id` and `/blog-post/:id` for social crawlers — this is a non-trivial, correctly-targeted solution to the classic "SPA pages have no real meta tags" SEO problem, and both Nginx configs route crawler-relevant paths to it before falling through to the SPA. This is well above the baseline for a React SPA.

**Potential problems requiring verification:**
- Confirm `robots.txt` (referenced alongside sitemap generation) doesn't accidentally disallow `/property/` or `/blog-post/` paths — not inspected this pass.
- Confirm the JSON-LD emitted by `seoMeta.mjs` uses the `RealEstateListing`/`Residence` Schema.org type (not just generic `WebPage`) for property pages — proper structured data here directly affects Google's rich-result eligibility for real estate listings.

---

## 11. Code Quality & Maintainability Audit

- **Confirmed:** 5 frontend files exceed 700 lines (Section 3); this is the single clearest code-quality finding, concrete and actionable.
- **Confirmed:** backend has `eslint.config.js` + `.eslintrc.json` (two ESLint config formats present — likely a leftover from an ESLint 8→9 migration; verify only one is actually used by `npm run lint` and delete the other to avoid confusion).
- **Confirmed:** `madge --circular` is already wired into frontend `package.json` scripts — good existing practice; just confirm it runs in CI.
- Comment quality in the backend is notably good where it matters (e.g., the `auth.ts` JWT-trust tradeoff, the `rateLimiter.ts` per-route rationale, the `Dockerfile` prerender-server rationale) — these explain *why*, not *what*, which is the correct use of comments. This is worth preserving as a team norm when you add more code.

---

## 12. Testing & Reliability Audit

- **Backend:** 10 test files exist (`auth.test.ts`, `property.test.ts`, `stats.test.ts`, `upload.test.ts`, `swagger.test.ts`, `emailQueue.test.ts`, `AppError.test.ts`, `requestContext.test.ts`, `seoInjector.test.ts`) — auth, properties, uploads, and stats are covered; **appointments, favorites, messages, notifications, ratings, demands, transactions, locations, users, and settings modules have no test files at all.** For a platform whose core value is appointment booking and property transactions, this is the most important testing gap.
- **Frontend:** 1 test file total despite `vitest` being fully configured — essentially no frontend test coverage.
- **Reliability:** structured JSON logging via Winston (`src/core/logger/logger.ts`) with separate `app.log`/`error.log`/`exceptions.log`/`rejections.log` files, Sentry wired for both frontend and backend (`VITE_SENTRY_DSN`/`SENTRY_DSN`), and `docker-compose.yml` healthchecks + `restart: always` on every service — this is a genuinely solid reliability baseline already in place.
- **Confirmed gap:** the recurring Redis abort error (Section 4) was found specifically because logs are being kept and are readable — the logging investment is already paying for itself; the next step is routing `logger.error` calls to an alert (Sentry already captures unhandled exceptions, but this particular error is caught and only logged, so confirm it's also reaching Sentry, or add alerting on repeated `[ANALYTICS]` errors).
- No automated backup verification, rollback script, or uptime-monitoring config is visible in this repository (these typically live outside the app repo, e.g. a cron job on the VPS or a separate ops repo) — `src/scripts/backup.ts` exists, confirming a backup script is at least written; **verify it actually runs on a schedule on the VPS and that a restore has been test-run at least once.** *(Update: replaced by the nightly `infra/backup/` job, with restore steps in `infra/backup/RESTORE.md`; the old PM2-era `backup.ts`/`restore.sh` were removed.)*

---

## 13. Critical Issues

### 13.1 — Most likely root cause of the Cloudflare 521 "Web server is down" error
**Severity: Critical (P0).** **Confidence: Evidence-based inference, not confirmed against the live VPS — verify with the commands below before acting.**

`docker-compose.yml` defines exactly four services: `redis`, `db`, `backend`, `frontend`. **There is no Nginx/reverse-proxy service in this file.** Yet `nginx.docker.conf` is written to proxy using Docker Compose's internal service-name DNS (`proxy_pass http://backend:5000;`, `proxy_pass http://frontend:8080` implied by context) — names that **only resolve from inside the `lookimmo_network` Docker network**, not from the VPS host's own Nginx/host network namespace.

Two ways this plays out, both consistent with a 521:
1. If Nginx runs on the **host** (as `Look-Immo-API/nginx.conf` is written to expect, with `127.0.0.1:5000`), then `nginx.docker.conf` is simply the wrong file and isn't the one in effect — not itself the cause, but its presence means there's a live risk that someone *will* deploy it by mistake, at which point Nginx's config test fails at reload (`backend`/`frontend` hostnames don't resolve on the host), Nginx refuses to reload or crashes, port 443 stops listening, and Cloudflare — which depends on the origin accepting a TCP connection — returns exactly "521: Web server is down."
2. If an Nginx **container** was *intended* to be added to `docker-compose.yml` to use `nginx.docker.conf` but that step was never finished/was removed, then the production deployment may currently have no container terminating TLS at all inside the Docker stack, meaning whatever *is* listening on 443 is either the host Nginx (using the other config, `127.0.0.1:5000` — which breaks the moment `backend` is only reachable at its Docker-internal IP/hostname and not on `127.0.0.1` on the host) or nothing, which also produces a 521.

**How to confirm on the VPS (safe, read-only commands):**
```powershell
# Which nginx config is actually active?
sudo nginx -T 2>&1 | grep -A2 "server_name look-immo"
# Is nginx running, and is 443 actually listening?
sudo systemctl status nginx
sudo ss -tulpn | grep ':443'
# Is the backend container healthy and reachable?
docker compose ps
docker compose logs backend --tail=100
docker compose exec backend curl -sf http://localhost:5000/health
# If nginx runs on the host (not in Docker), can it reach the backend container's port?
curl -sf http://127.0.0.1:5000/health
```
**Do not restart production services or edit the live Nginx config without running these checks first** — per the audit's own rules, I have not touched anything, and I'd recommend you (or I, with your explicit go-ahead on each step) run the diagnostics above before changing anything live.

### 13.2 — CSP effectively disabled
Severity: High (see Section 7.3). Fix is self-contained (one middleware option + two Nginx header lines) and low-risk to roll out with a staging test first.

### 13.3 — Silent Redis abort errors
Severity: Medium (see Section 4 / Section 12). Confirm whether this is still occurring in production or was specific to a local/dev run; if production, this means visit-analytics data is being lost on a recurring basis.

---

## 14. Prioritized Improvement Roadmap

### P0 — Critical
| # | Problem | Solution | Files | Complexity | Benefit | Risk |
|---|---|---|---|---|---|---|
| 1 | Cloudflare 521 risk from dual/ambiguous Nginx config vs. missing reverse-proxy service in Compose | Confirm which config is live on the VPS (Section 13.1 commands); either add an `nginx` service to `docker-compose.yml` using `nginx.docker.conf`, or delete `nginx.docker.conf` and keep host-Nginx + `nginx.conf` as the single source of truth | `docker-compose.yml`, `nginx.docker.conf`, `Look-Immo-API/nginx.conf` | Low (config-only) | Eliminates recurrence of the 521 outage | Low if done with a staging reload test (`nginx -t`) before `reload` |
| 2 | CSP disabled app-wide | Re-enable Helmet CSP with an explicit directive set (no `unsafe-eval`; use nonces/hashes instead of `unsafe-inline` for the few inline scripts that need it); tighten the Nginx CSP header to match | `src/index.ts:100-108`, `nginx.conf`, `nginx.docker.conf` | Medium (need to find every inline script/style and nonce or externalize it) | Closes the main XSS defense-in-depth gap | Medium — a too-strict CSP can silently break a working script; roll out on staging first, watch CSP report-only mode before enforcing |

### P1 — High priority
| # | Problem | Solution | Files | Complexity | Benefit | Risk |
|---|---|---|---|---|---|---|
| 3 | Rate limiter uses in-memory store, won't scale horizontally | Swap to `rate-limit-redis` using the existing Redis connection | `src/middleware/rateLimiter.ts` | Low | Correct rate limiting the moment you add a second backend replica | Low |
| 4 | Recurring Redis abort error silently dropping analytics writes | Add exponential backoff + a `maxRetriesPerRequest`/connect-timeout tune on the Redis client, and route this specific error to Sentry so it alerts instead of only logging | `src/core/cache/redis.ts`, `stats.service.ts` flush logic | Low-Medium | Stops silent data loss on visit analytics | Low |
| 5 | 5 admin frontend components over 700 lines | Split by responsibility (list/filters/modal/hook) after adding smoke tests | `features/properties/admin/PropertiesManagement.tsx` + 4 others | Medium-High (needs care not to regress behavior) | Faster future admin feature work, fewer unrelated re-renders | Medium without tests first — add tests before splitting |
| 6 | Appointment ownership via email/phone string match instead of a FK | Add nullable `userId` on `Appointment`, set it when a logged-in client books; keep email/phone fallback for anonymous bookings | `prisma/schema.prisma`, `appointment.controller.ts` | Medium (migration + backfill) | Removes a fragile authorization pattern | Medium — needs a DB migration and backfill plan |

### P2 — Medium priority
| # | Problem | Solution | Files | Complexity | Benefit | Risk |
|---|---|---|---|---|---|---|
| 7 | Near-zero test coverage on 8+ backend modules and almost all frontend | Add integration tests for appointments, favorites, messages first (highest business value), then property-adjacent frontend components | `src/modules/*`, frontend `features/*` | High (ongoing) | Safety net for all future refactors (including #5, #6 above) | Low |
| 8 | Two parallel ESLint configs, two parallel Nginx configs | Delete the unused one of each pair, document which is canonical | `eslint.config.js`/`.eslintrc.json`, both nginx configs | Low | Removes a recurring source of "which file do I edit" confusion | Low |
| 9 | Verify SPA bundle isn't shipping `recharts`/`leaflet` into the main chunk | Confirm/add route-level code splitting in `vite.config.ts` for admin and map-heavy routes | `vite.config.ts`, `pages/AdminPanel.tsx` | Low-Medium | Faster homepage/listings LCP | Low |
| 10 | SEO: confirm `robots.txt` and JSON-LD `@type` for property pages | Review `server/seoMeta.mjs` output against Schema.org `RealEstateListing` | `server/seoMeta.mjs`, `robots.txt` | Low | Better Google rich-result eligibility | Low |

### P3 — Long-term
| # | Problem | Solution | Files | Complexity | Benefit | Risk |
|---|---|---|---|---|---|---|
| 11 | No full-text/trigram search index on Property/Blog text fields | Add Postgres `pg_trgm` GIN index once listing volume grows | `prisma/schema.prisma` | Medium | Keeps search fast as inventory grows | Low |
| 12 | No automated backup-restore drill evidence | Schedule a periodic restore test of the nightly backup against a scratch DB | `infra/backup/` | Medium | Confidence backups actually work when needed | Low |
| 13 | 15-min/2-hour access-token window before a role change/deactivation takes effect | Consider a short-TTL Redis denylist for immediate revocation if that SLA matters to you | `src/middleware/auth.ts` | Medium | Faster security response to account compromise/role change | Low |

---

## 15. Recommended Target Architecture

No target-architecture change is warranted — the current module/feature-folder split, Prisma+Postgres, Redis cache/queue, and Nginx+Docker deployment shape are all appropriate for this app's scale and will comfortably support growth to several multiples of current traffic. The recommended "target state" is simply: **the same architecture, with the P0/P1 items above resolved** — specifically a single unambiguous reverse-proxy config, CSP actually enforced, Redis-backed rate limiting, and real test coverage on the business-critical modules (appointments, transactions).

---

## 16. Final Professional Assessment

This is an above-average codebase for its category: the team has clearly already applied real security and reliability thinking (refresh-token rotation, per-endpoint rate limits, structured logging, Sentry, proper indexing) rather than cargo-culting a tutorial setup. The issues found are specific, bounded, and don't require re-architecture — they require: fixing the proxy/Compose mismatch behind the 521 incident, re-enabling a real CSP, hardening one authorization pattern, and investing in test coverage before the admin UI's large components get any larger. Tackle items in the order given in Section 14; each is independently shippable and testable before moving to the next.

---

## After This Audit — What I'd Do First

**Top 10 problems** (most severe first): 521/Nginx-Compose mismatch (13.1) · CSP disabled (7.3/13.2) · silent Redis abort errors (4/12/13.3) · in-memory rate limiter won't scale (P1-3) · appointment ownership by string match (P1-6) · near-zero test coverage on business-critical modules (P2-7) · 5 admin god-components (P1-5) · two ambiguous Nginx configs (P2-8) · unverified CSP/length validation on registration (4) · unverified bundle splitting for admin/map chunks (P2-9).

**Top 10 highest-impact improvements:** same list, reordered by effort-to-impact — the Nginx/Compose fix and the CSP fix are both config-only and highest impact per hour spent; everything else in P1/P2 follows.

**Recommended order:** P0 items first (both are config changes, verify on staging before touching production Nginx), then P1 items in the order listed, then P2, then P3.

**Risks to existing functionality:** the CSP fix (#2) is the one with real regression risk — a too-strict policy breaks a working inline script silently; always roll it out in `Content-Security-Policy-Report-Only` first and watch for violations before enforcing. The appointment `userId` FK (#6) needs a backfill migration, not just a schema change. Everything else (Redis store swap, ESLint/Nginx cleanup, test additions) is low-risk and purely additive.

I have not changed, deleted, or deployed anything. Let me know which items you'd like to tackle first, and whether you want me to start the dev server / open the live site for the visual UI/UX and Lighthouse pass that this report flagged as unmeasured.
