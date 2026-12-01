# Project Status — Legal Case Diary & AI Summarizer

**As of 30 Nov 2026** · Source: [TASKS.md](TASKS.md)

## Overall: 15 of 43 tasks done (35%)

`███░░░░░░░` ✅ **15 done** · 🔄 **0 in progress** · ⬜ **28 pending**

| Phase | Done | Pending | Progress | Status |
|---|:-:|:-:|---|---|
| 0. Foundations | 8 | 0 | `██████████` 100% | ✅ Complete |
| 1. Personal diary | 7 | 2 | `████████░░` 78% | 🟡 Awaiting trial |
| 2. Chambers & roles | 0 | 7 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 3. Conflicts & import | 0 | 3 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 4. AI summarizer | 0 | 7 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 5. Monetization | 0 | 5 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 6. Hardening & launch | 0 | 4 | `░░░░░░░░░░` 0% | ⬜ Not started |

## What's next

1. **Use the diary for real for one week.** This closes Phase 1, and Phase 2 can't start until it passes. First check that the development database has the latest migration.
2. **Add the UI test to the repo and CI** (deferred for now; can run alongside the trial).
3. **Confirm the 7 open decisions** (listed at the bottom).
4. **Start Phase 2:** Chambers & roles.

## Tasks by phase

### Phase 0 — Foundations (8/8)
- ✅ Monorepo setup (Docker Compose written, not yet tested)
- ✅ API bootstrap
- ✅ CI pipeline
- ✅ Database schema and first migration
- ✅ Login and signup
- ✅ Permissions and workspace guards
- ✅ Audit log writer
- ✅ Exit check: tenant isolation and role tests

### Phase 1 — Personal diary (7/9)
- ✅ Case management
- ✅ Hearings and daily cause list
- ✅ Quick-add
- ✅ Availability calendar
- ✅ Edit hearing
- ✅ UI check in browser
- ⬜ **Exit check: one-week trial by a lawyer**
- ✅ Secure login cookie
- ⬜ **UI test in repo and CI** (deferred)

### Phase 2 — Chambers & roles (0/7)
- ⬜ Create chamber and invite members
- ⬜ Personal / Chamber workspace toggle
- ⬜ Role permissions in API and UI
- ⬜ Duplicate to other workspace
- ⬜ Audit history and "Last updated by"
- ⬜ Member removal
- ⬜ Exit check: role tests pass, audit log tamper-proof

### Phase 3 — Conflicts & import (0/3)
- ⬜ Hearing conflict detection
- ⬜ CSV/XLSX bulk import
- ⬜ Import audit and duplicate protection

### Phase 4 — AI summarizer (0/7)
- ⬜ PDF upload and storage
- ⬜ Summarize background job
- ⬜ Page citations, document text only
- ⬜ Scanned PDF handling
- ⬜ Usage limits
- ⬜ Disclaimer and retention policy
- ⬜ Exit check: 10 judgments, no fabricated citations

### Phase 5 — Monetization (0/5)
- ⬜ Razorpay subscriptions
- ⬜ Billing history, cancel and downgrade
- ⬜ Paywall
- ⬜ Ads for free tier
- ⬜ Exit check: upgrade and cancel tested

### Phase 6 — Hardening & launch (0/4)
- ⬜ Privacy, terms, data export and deletion
- ⬜ Monitoring, rate limits, backups
- ⬜ Accessibility and browser testing
- ⬜ Legal review of advertising rules

## Open decisions (0/7 confirmed)

Not included in the 43 tasks. These were due before Phase 1; a default is chosen for most.

| Decision | Current default | Status |
|---|---|---|
| Tech stack | NestJS, MySQL 8, Next.js | ⬜ Unconfirmed |
| ORM and hosting | TypeORM; hosting not decided | ⬜ Unconfirmed |
| Payments | Razorpay | ⬜ Unconfirmed |
| AI approach | Anthropic API, PDFs up to 200 pages | ⬜ Unconfirmed |
| Hearing fields | Add time/session and assigned lawyer | ⬜ Unconfirmed |
| Free AI limit | e.g. 3 docs or 150 pages a month | ⬜ Unconfirmed |
| Personal user without a chamber | Allowed | ⬜ Unconfirmed |
