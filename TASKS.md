# TASKS.md — Legal Case Diary & AI Summarizer MVP

Status legend: `[ ]` todo · `[~]` in progress · `[x]` done. Every task has an ID (`phase.position`; `F` for follow-ups). Use it when referring to a task; add new tasks at the end of a section and never renumber. Each phase ships on its own ("land, then expand"). Don't start a phase until the previous one's exit criteria pass.

## Decisions to confirm before Phase 1 (defaults chosen; change if wrong)
- [ ] Stack: **NestJS custom backend** (**MySQL 8** + TypeORM, JWT auth, BullMQ/Redis, S3/MinIO) + Next.js frontend. Tenancy/roles enforced in the API (guards + scoped repositories). MySQL has no RLS, so isolation relies on the scoped repositories + e2e isolation tests. *(Changed from Postgres on 2026-11-29 at the owner's request.)*
- [ ] ORM: **TypeORM** *(changed from Prisma on 2026-11-29 at the owner's request)*. Hosting/deploy target: TBD.
- [ ] Payments: Razorpay (India-first). Stripe later if needed.
- [ ] AI: Anthropic API, full-document-in-context (no vector DB) for ≤200-page PDFs. See Risks R5.
- [x] Hearings have a **time** (or session: morning/afternoon) and an **assigned lawyer** — PRD schema omits both but US6/US7 require them. *(confirmed by the owner, 2026-12-01)*
- [ ] Free-tier AI limit (e.g. 3 docs or 150 pages / month).
- [ ] Is a personal user allowed to exist without a chamber? (assumed yes)

## Phase 0 — Foundations
- [x] **0.1** npm-workspaces monorepo: `apps/api` + `apps/web` (Next.js); local MySQL for development (the untested Docker Compose file was removed on 2026-12-01; the older project-local MySQL on :3307 in `/opt/homebrew/var/legal-diary-mysql` still starts with `npm run db:start` / `db:stop`)
- [x] **0.2** API bootstrap: config validation, pino logger w/ redaction, global ValidationPipe, exception filter, Helmet, CORS, throttler, Swagger, health check
- [x] **0.3** CI: lint + typecheck + unit + e2e (against test MySQL) *(the workflow file is only on the owner's computer, not on GitHub; see F.4)*
- [x] **0.4** TypeORM entities + migrations: users, chambers, chamber_members, cases, hearings, audit_logs (CHECK: exactly one of owner_user_id / chamber_id)
- [x] **0.5** Auth module: signup/login, argon2 hashing, JWT access + rotating refresh, email verification stub
- [x] **0.6** Permissions: `permissions.ts` matrix, JwtAuthGuard, WorkspaceGuard, RolesGuard, scoped repository base
- [x] **0.7** Audit: transactional audit writer + append-only DB grants *(the grant scripts were removed on 2026-12-01; the append-only triggers remain, but nothing now sets up a limited database user)*
- [x] **0.8** **Exit:** e2e tests prove cross-tenant access fails (personal↔personal, chamber↔chamber, non-member) and each role's permissions match the matrix

## Phase 1 — LAND: Personal diary (single user, no chambers, no money)
- [x] **1.1** Case CRUD (title, court, courtroom, judge, status)
- [x] **1.2** Hearing CRUD, Daily Cause List (US1 personal only)
- [x] **1.3** Persistent "+" quick-add: date picker, case autocomplete, <5s flow (US5)
- [x] **1.4** Monthly availability calendar, green/red (US6)
- [x] **1.5** Edit-hearing form (reschedule; null clears time/courtroom/judge)
- [x] **1.6** UI verified in headless Chromium: signup, quick-add, autocomplete, `n` shortcut, edit, calendar, case list, delete, reload, sign-out; no console errors
- [x] **1.7** **Exit:** a lawyer can run their real diary for a week (needs a human trial) *(confirmed done by the owner, 2026-12-01; Phase 2 had been approved to start before it)*
- [x] **1.8** Follow-up: move web tokens from localStorage to httpOnly cookies (refresh token in the cookie, access token in memory)
- [ ] **1.9** Follow-up: commit the Playwright UI test into the repo + CI *(deferred 2026-11-30 at the owner's request; draft scripts for the personal and chamber flows saved on 2026-12-01 in `claude-docs/ui-scripts/`)*

## Phase 2 — Chambers & roles
- [x] **2.1** Create chamber, invite members, roles Partner/Associate/Clerk (US3)
- [x] **2.2** Workspace toggle Personal ↔ Chamber; separate cause list/directory/calendar (US1)
- [x] **2.3** Role matrix enforced in guards + UI; MySQL has no RLS — defense in depth instead via a least-privilege app DB user and the e2e tenant-isolation suite (clerk: add/edit, no delete/reassign)
- [x] **2.4** Duplicate-to-other-workspace action (US2) — copy only Title/Court/Judge/Date, never notes
- [x] **2.5** Audit trail: transactional writes + DB trigger backstop to audit_logs; "Last updated by" UI; history view (US4)
- [x] **2.6** Member removal flow (access revoked, history retained)
- [x] **2.7** **Exit:** role matrix test suite green; audit log cannot be edited/deleted by any app role *(verified 2026-12-01 on a temporary MySQL, with the grant scripts that were removed later that day; the development database was migrated and tested, but its user has full rights; CI not yet)*

## Follow-ups — Delivery setup (added 2026-12-01; can run alongside any phase, in this order)
- [x] **F.1** Commit and push to GitHub *(done 2026-12-01: public repository https://github.com/legaldiary4u-lang/LegalDiary, pushed without the CI file; the owner deferred CI, now F.4)*
- [ ] **F.2** Protect `main`: changes go through pull requests *(deferred 2026-12-01 at the owner's request; also require both CI jobs to pass once F.4 is done)*
- [ ] **F.3** Pre-commit hook that runs lint and typecheck *(deferred 2026-12-01 at the owner's request)*
- [ ] **F.4** Add `.github/workflows/ci.yml` on GitHub and get the first CI run green *(deferred 2026-12-01 at the owner's request; the saved token lacks the `workflow` permission, so add the file on the GitHub website or use a token that has it)*
- [ ] **F.5** Before any deployment, set up a limited database user: reads and changes data, only adds to and reads `audit_log`, cannot change the schema; plus a check that proves it (`CLAUDE.md` rule 4) *(deferred 2026-12-01 at the owner's request; still required before any deployment)*
- [x] **F.6** UI and screen sizes: phones, tablets and wide screens (web only; same colours and features; added 2026-12-01 at the owner's request; verified by the owner, 2026-12-03)
- [x] **F.7** Colour system, contrast and interaction states (web only; same hues and layout; added 2026-12-01 at the owner's request; verified by the owner, 2026-12-03)
- [x] **F.8** UI visual refresh: fonts and brand, icons, skeletons and empty states, sidebar and tab bar, day summary on the home page (web only; plan in `claude-docs/2026-12-03-001-ui-visual-refresh.md`; added 2026-12-03 at the owner's request; all 5 phases built, waiting for your check)
- [x] **F.9** Row actions as icons: icon with a tooltip for a mouse, icon plus word on touch screens; cause list, case list, members and invites (web only; plan in `claude-docs/2026-12-03-002-row-action-icons.md`; added 2026-12-03 at the owner's request; verified by the owner, 2026-12-03)
- [x] **F.10** Visual hierarchy for details: time block, strong titles, chips, icon-led details, role and status pills, relative times; cause list, case list, conflicts, activity, members, invites, import report (web only; plan in `claude-docs/2026-12-03-003-visual-hierarchy.md`; build after F.9; added 2026-12-03 at the owner's request; verified by the owner, 2026-12-03)
- [x] **F.11** Rename a chamber *(plan in `claude-docs/2026-12-03-004-chamber-names-delete-dropdowns-import-sample.md`; added 2026-12-03 at the owner's request; approved 2026-12-03; verified by the owner, 2026-12-03)*
- [x] **F.12** Chamber names are unique for a user *(plan in `claude-docs/2026-12-03-004-chamber-names-delete-dropdowns-import-sample.md`; added 2026-12-03 at the owner's request; approved 2026-12-03; verified by the owner, 2026-12-03)*
- [x] **F.13** Warning dialog before anything is deleted *(plan in `claude-docs/2026-12-03-004-chamber-names-delete-dropdowns-import-sample.md`; added 2026-12-03 at the owner's request; approved 2026-12-03; verified by the owner, 2026-12-03)*
- [x] **F.14** Better dropdowns *(plan in `claude-docs/2026-12-03-004-chamber-names-delete-dropdowns-import-sample.md`; added 2026-12-03 at the owner's request; approved 2026-12-03; verified by the owner, 2026-12-03)*
- [x] **F.15** Sample template on the import screen *(plan in `claude-docs/2026-12-03-004-chamber-names-delete-dropdowns-import-sample.md`; added 2026-12-03 at the owner's request; approved 2026-12-03; verified by the owner, 2026-12-03)*
- [~] **F.16** Free deployment for a demo with made-up data: web on Vercel, API on Render, database on TiDB Cloud Starter; includes F.5 (plan in `claude-docs/2026-12-03-005-free-deployment.md`; added and approved 2026-12-03 at the owner's request)

## Phase 3 — Conflict detection & bulk import
- [x] **3.1** Conflict check across personal + chamber for same lawyer/time/different court (US7) *(built with warnings on the cause list and hearing forms; verified by the owner, 2026-12-01)*
- [x] **3.2** CSV/XLSX drag-drop import: column mapping, row-level validation report, dry run, then commit (US8) *(verified by the owner, 2026-12-01)*
- [x] **3.3** Import writes audit entries; idempotent re-upload (dedupe key) *(verified by the owner, 2026-12-01)*

## Phase 4 — AI summarizer (free, metered, no payment yet)
- [ ] **4.1** Private S3/MinIO bucket, PDF upload (multipart, presigned or streamed) (size/page/type limits, virus scan hook)
- [ ] **4.2** BullMQ summarize job + status polling endpoint; strict 3-section schema: Ratio Decidendi / Precedents Cited / Final Verdict (US9)
- [ ] **4.3** Grounding: only uploaded text; each point cites page numbers; "not stated in document" fallback
- [ ] **4.4** Scanned-PDF detection (OCR or reject with message)
- [ ] **4.5** Usage metering: atomic counter, check-and-increment in one DB transaction (US10)
- [ ] **4.6** Disclaimer in UI; delete-after-N-days retention policy
- [ ] **4.7** **Exit:** eval set of 10 real judgments — zero fabricated citations

## Phase 5 — Monetization
- [ ] **5.1** Razorpay subscriptions + webhook (signature verified, idempotent) → `subscription_tier`
- [ ] **5.2** Payments table, billing history, cancel/downgrade handling
- [ ] **5.3** Paywall modal when free limit hit (US10)
- [ ] **5.4** Ad slots rendered only for Free tier (US11); fixed-size, no third-party scripts initially
- [ ] **5.5** **Exit:** upgrade → limits lifted → cancel → reverts, all tested with sandbox

## Phase 6 — Hardening / launch
- [ ] **6.1** Privacy policy, ToS, DPDP Act consent, data export & account deletion
- [ ] **6.2** Rate limiting, error monitoring, backups + restore drill
- [ ] **6.3** Accessibility pass, desktop browser matrix
- [ ] **6.4** Legal review of ad content rules (Bar Council of India advertising restrictions)

## Out of scope for MVP
Mobile apps, court-website scraping/e-Courts sync, notifications/reminders, multi-chamber membership UI polish, ad-network integration.
