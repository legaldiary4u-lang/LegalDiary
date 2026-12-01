# TASKS.md — Legal Case Diary & AI Summarizer MVP

Status legend: `[ ]` todo · `[~]` in progress · `[x]` done. Each phase ships on its own ("land, then expand"). Don't start a phase until the previous one's exit criteria pass.

## Decisions to confirm before Phase 1 (defaults chosen; change if wrong)
- [ ] Stack: **NestJS custom backend** (**MySQL 8** + TypeORM, JWT auth, BullMQ/Redis, S3/MinIO) + Next.js frontend. Tenancy/roles enforced in the API (guards + scoped repositories). MySQL has no RLS, so isolation relies on the scoped repositories + e2e isolation tests. *(Changed from Postgres on 2026-11-29 at the owner's request.)*
- [ ] ORM: **TypeORM** *(changed from Prisma on 2026-11-29 at the owner's request)*. Hosting/deploy target: TBD.
- [ ] Payments: Razorpay (India-first). Stripe later if needed.
- [ ] AI: Anthropic API, full-document-in-context (no vector DB) for ≤200-page PDFs. See Risks R5.
- [ ] Hearings have a **time** (or session: morning/afternoon) and an **assigned lawyer** — PRD schema omits both but US6/US7 require them.
- [ ] Free-tier AI limit (e.g. 3 docs or 150 pages / month).
- [ ] Is a personal user allowed to exist without a chamber? (assumed yes)

## Phase 0 — Foundations
- [x] npm-workspaces monorepo: `apps/api` + `apps/web` (Next.js); docker-compose written but untested (Docker not installed locally — dev uses a project-local MySQL on :3307 in `/opt/homebrew/var/legal-diary-mysql`; `npm run db:start` / `db:stop`)
- [x] API bootstrap: config validation, pino logger w/ redaction, global ValidationPipe, exception filter, Helmet, CORS, throttler, Swagger, health check
- [x] CI: lint + typecheck + unit + e2e (against test MySQL)
- [x] TypeORM entities + migrations: users, chambers, chamber_members, cases, hearings, audit_logs (CHECK: exactly one of owner_user_id / chamber_id)
- [x] Auth module: signup/login, argon2 hashing, JWT access + rotating refresh, email verification stub
- [x] Permissions: `permissions.ts` matrix, JwtAuthGuard, WorkspaceGuard, RolesGuard, scoped repository base
- [x] Audit: transactional audit writer + append-only DB grants
- [x] **Exit:** e2e tests prove cross-tenant access fails (personal↔personal, chamber↔chamber, non-member) and each role's permissions match the matrix

## Phase 1 — LAND: Personal diary (single user, no chambers, no money)
- [x] Case CRUD (title, court, courtroom, judge, status)
- [x] Hearing CRUD, Daily Cause List (US1 personal only)
- [x] Persistent "+" quick-add: date picker, case autocomplete, <5s flow (US5)
- [x] Monthly availability calendar, green/red (US6)
- [x] Edit-hearing form (reschedule; null clears time/courtroom/judge)
- [x] UI verified in headless Chromium: signup, quick-add, autocomplete, `n` shortcut, edit, calendar, case list, delete, reload, sign-out; no console errors
- [ ] **Exit:** a lawyer can run their real diary for a week (needs a human trial)
- [x] Follow-up: move web tokens from localStorage to httpOnly cookies (refresh token in the cookie, access token in memory)
- [ ] Follow-up: commit the Playwright UI test into the repo + CI *(deferred 2026-11-30 at the owner's request)*

## Phase 2 — Chambers & roles
- [ ] Create chamber, invite members, roles Partner/Associate/Clerk (US3)
- [ ] Workspace toggle Personal ↔ Chamber; separate cause list/directory/calendar (US1)
- [ ] Role matrix enforced in guards + UI; MySQL has no RLS — defense in depth instead via a least-privilege app DB user and the e2e tenant-isolation suite (clerk: add/edit, no delete/reassign)
- [ ] Duplicate-to-other-workspace action (US2) — copy only Title/Court/Judge/Date, never notes
- [ ] Audit trail: transactional writes + DB trigger backstop to audit_logs; "Last updated by" UI; history view (US4)
- [ ] Member removal flow (access revoked, history retained)
- [ ] **Exit:** role matrix test suite green; audit log cannot be edited/deleted by any app role

## Phase 3 — Conflict detection & bulk import
- [ ] Conflict check across personal + chamber for same lawyer/time/different court (US7)
- [ ] CSV/XLSX drag-drop import: column mapping, row-level validation report, dry run, then commit (US8)
- [ ] Import writes audit entries; idempotent re-upload (dedupe key)

## Phase 4 — AI summarizer (free, metered, no payment yet)
- [ ] Private S3/MinIO bucket, PDF upload (multipart, presigned or streamed) (size/page/type limits, virus scan hook)
- [ ] BullMQ summarize job + status polling endpoint; strict 3-section schema: Ratio Decidendi / Precedents Cited / Final Verdict (US9)
- [ ] Grounding: only uploaded text; each point cites page numbers; "not stated in document" fallback
- [ ] Scanned-PDF detection (OCR or reject with message)
- [ ] Usage metering: atomic counter, check-and-increment in one DB transaction (US10)
- [ ] Disclaimer in UI; delete-after-N-days retention policy
- [ ] **Exit:** eval set of 10 real judgments — zero fabricated citations

## Phase 5 — Monetization
- [ ] Razorpay subscriptions + webhook (signature verified, idempotent) → `subscription_tier`
- [ ] Payments table, billing history, cancel/downgrade handling
- [ ] Paywall modal when free limit hit (US10)
- [ ] Ad slots rendered only for Free tier (US11); fixed-size, no third-party scripts initially
- [ ] **Exit:** upgrade → limits lifted → cancel → reverts, all tested with sandbox

## Phase 6 — Hardening / launch
- [ ] Privacy policy, ToS, DPDP Act consent, data export & account deletion
- [ ] Rate limiting, error monitoring, backups + restore drill
- [ ] Accessibility pass, desktop browser matrix
- [ ] Legal review of ad content rules (Bar Council of India advertising restrictions)

## Out of scope for MVP
Mobile apps, court-website scraping/e-Courts sync, notifications/reminders, multi-chamber membership UI polish, ad-network integration.
