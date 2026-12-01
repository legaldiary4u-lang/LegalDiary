# Project Status — Legal Case Diary & AI Summarizer

**As of 1 Dec 2026** · Source: [TASKS.md](TASKS.md)

## Overall: 23 of 46 tasks done (50%)

`█████░░░░░` ✅ **23 done** · 🔄 **1 in progress** · ⬜ **22 pending**

| Phase | Done | Pending | Progress | Status |
|---|:-:|:-:|---|---|
| 0. Foundations | 8 | 0 | `██████████` 100% | ✅ Complete |
| 1. Personal diary | 8 | 1 | `█████████░` 89% | 🟡 Waiting on 1.9 (deferred) |
| 2. Chambers & roles | 7 | 0 | `██████████` 100% | ✅ Complete |
| F. Delivery setup follow-ups | 0 | 3 | `░░░░░░░░░░` 0% | 🔄 In progress |
| 3. Conflicts & import | 0 | 3 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 4. AI summarizer | 0 | 7 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 5. Monetization | 0 | 5 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 6. Hardening & launch | 0 | 4 | `░░░░░░░░░░` 0% | ⬜ Not started |

## What's next

1. **Update the development database and try Phase 2.** Run `./scripts/setup-local-db.sh` (add `TEST_DB_NAME` to `apps/api/.env` first), then `npm run dev:api` and `npm run dev:web`.
2. **F.1, F.2, F.3: delivery setup**, in order (push to GitHub, protect `main`, pre-commit hook). For F.1 the code is pushed; add `.github/workflows/ci.yml` on GitHub and get a green run.
3. **1.9: UI test in repo and CI** (deferred). It is the last open task in Phase 1.
4. **Confirm the 7 open decisions** (listed at the bottom) before starting Phase 3, which relies on the hearing time and assigned lawyer.

## Tasks by phase

### Phase 0 — Foundations (8/8)
- ✅ **0.1** Monorepo setup (Docker Compose written, not yet tested)
- ✅ **0.2** API bootstrap
- ✅ **0.3** CI pipeline
- ✅ **0.4** Database schema and first migration
- ✅ **0.5** Login and signup
- ✅ **0.6** Permissions and workspace guards
- ✅ **0.7** Audit log writer
- ✅ **0.8** Exit check: tenant isolation and role tests

### Phase 1 — Personal diary (8/9)
- ✅ **1.1** Case management
- ✅ **1.2** Hearings and daily cause list
- ✅ **1.3** Quick-add
- ✅ **1.4** Availability calendar
- ✅ **1.5** Edit hearing
- ✅ **1.6** UI check in browser
- ✅ **1.7** Exit check: one-week trial by a lawyer
- ✅ **1.8** Secure login cookie
- ⬜ **1.9** **UI test in repo and CI** (deferred)

### Phase 2 — Chambers & roles (7/7)
- ✅ **2.1** Create chamber and invite members
- ✅ **2.2** Personal / Chamber workspace toggle
- ✅ **2.3** Role permissions in API and UI
- ✅ **2.4** Duplicate to other workspace
- ✅ **2.5** Audit history and "Last updated by"
- ✅ **2.6** Member removal
- ✅ **2.7** Exit check: role tests pass, audit log tamper-proof

### Follow-ups — Delivery setup (0/3)
- 🔄 **F.1** Push to GitHub and pass the first CI run (code pushed; waiting for the CI file to be added on GitHub, then a green run)
- ⬜ **F.2** Protect the main branch
- ⬜ **F.3** Pre-commit hook for lint and type checks

### Phase 3 — Conflicts & import (0/3)
- ⬜ **3.1** Hearing conflict detection
- ⬜ **3.2** CSV/XLSX bulk import
- ⬜ **3.3** Import audit and duplicate protection

### Phase 4 — AI summarizer (0/7)
- ⬜ **4.1** PDF upload and storage
- ⬜ **4.2** Summarize background job
- ⬜ **4.3** Page citations, document text only
- ⬜ **4.4** Scanned PDF handling
- ⬜ **4.5** Usage limits
- ⬜ **4.6** Disclaimer and retention policy
- ⬜ **4.7** Exit check: 10 judgments, no fabricated citations

### Phase 5 — Monetization (0/5)
- ⬜ **5.1** Razorpay subscriptions
- ⬜ **5.2** Billing history, cancel and downgrade
- ⬜ **5.3** Paywall
- ⬜ **5.4** Ads for free tier
- ⬜ **5.5** Exit check: upgrade and cancel tested

### Phase 6 — Hardening & launch (0/4)
- ⬜ **6.1** Privacy, terms, data export and deletion
- ⬜ **6.2** Monitoring, rate limits, backups
- ⬜ **6.3** Accessibility and browser testing
- ⬜ **6.4** Legal review of advertising rules

## Open decisions (0/7 confirmed)

Not included in the 46 tasks. These were due before Phase 1; a default is chosen for most.

| Decision | Current default | Status |
|---|---|---|
| Tech stack | NestJS, MySQL 8, Next.js | ⬜ Unconfirmed |
| ORM and hosting | TypeORM; hosting not decided | ⬜ Unconfirmed |
| Payments | Razorpay | ⬜ Unconfirmed |
| AI approach | Anthropic API, PDFs up to 200 pages | ⬜ Unconfirmed |
| Hearing fields | Add time/session and assigned lawyer | ⬜ Unconfirmed |
| Free AI limit | e.g. 3 docs or 150 pages a month | ⬜ Unconfirmed |
| Personal user without a chamber | Allowed | ⬜ Unconfirmed |
