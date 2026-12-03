# Project Status — Legal Case Diary & AI Summarizer

**As of 3 Dec 2026** · Source: [TASKS.md](TASKS.md)

## Overall: 37 of 59 tasks done (63%)

`██████░░░░` ✅ **37 done** · 🔄 **1 in progress** · ⬜ **21 pending**

| Phase | Done | Pending | Progress | Status |
|---|:-:|:-:|---|---|
| 0. Foundations | 8 | 0 | `██████████` 100% | ✅ Complete |
| 1. Personal diary | 8 | 1 | `█████████░` 89% | 🟡 Waiting on 1.9 (deferred) |
| 2. Chambers & roles | 7 | 0 | `██████████` 100% | ✅ Complete |
| F. Delivery setup follow-ups | 11 | 5 | `███████░░░` 69% | 🔄 In progress (F.16); F.2–F.4 deferred |
| 3. Conflicts & import | 3 | 0 | `██████████` 100% | ✅ Complete |
| 4. AI summarizer | 0 | 7 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 5. Monetization | 0 | 5 | `░░░░░░░░░░` 0% | ⬜ Not started |
| 6. Hardening & launch | 0 | 4 | `░░░░░░░░░░` 0% | ⬜ Not started |

## What's next

1. **F.16: free demo deployment** (in progress). The API settings come first, then the TiDB database with **F.5**, the web changes and the deployment.
2. **Confirm the open decisions Phase 4 relies on** (AI approach and free AI limit, listed at the bottom).
3. **4.1: PDF upload and storage**, the first task of Phase 4. Nothing in the repo sets up S3-compatible storage yet; **4.2** then needs Redis and an Anthropic API key.

## Tasks by phase

### Phase 0 — Foundations (8/8)
- ✅ **0.1** Monorepo setup (Docker Compose since removed)
- ✅ **0.2** API bootstrap
- ✅ **0.3** CI pipeline (not on GitHub yet, see F.4)
- ✅ **0.4** Database schema and first migration
- ✅ **0.5** Login and signup
- ✅ **0.6** Permissions and workspace guards
- ✅ **0.7** Audit log writer (permission scripts since removed)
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
- ✅ **2.7** Exit check: role tests pass, audit log tamper-proof (permission scripts since removed)

### Follow-ups — Delivery setup (11/16)
- ✅ **F.1** Commit and push to GitHub
- ⬜ **F.2** Protect the main branch (deferred)
- ⬜ **F.3** Pre-commit hook for lint and type checks (deferred)
- ⬜ **F.4** CI on GitHub with a green run (deferred)
- ⬜ **F.5** Limited database user before deployment (deferred; required before deployment)
- ✅ **F.6** UI and screen sizes for phones, tablets and wide screens
- ✅ **F.7** Colour system, contrast and interaction states
- ✅ **F.8** UI visual refresh: brand, icons, sidebar, day summary 
- ✅ **F.9** Row actions as icons with a tooltip
- ✅ **F.10** Visual hierarchy for details
- ✅ **F.11** Rename a chamber
- ✅ **F.12** Unique chamber names per user
- ✅ **F.13** Warning before deleting
- ✅ **F.14** Better dropdowns
- ✅ **F.15** Sample import template
- 🔄 **F.16** Free demo deployment: Vercel, Render, TiDB (includes F.5)

### Phase 3 — Conflicts & import (3/3)
- ✅ **3.1** Hearing conflict detection
- ✅ **3.2** CSV/XLSX bulk import
- ✅ **3.3** Import audit and duplicate protection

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

## Open decisions (1/7 confirmed)

Not included in the 59 tasks. These were due before Phase 1; a default is chosen for most.

| Decision | Current default | Status |
|---|---|---|
| Tech stack | NestJS, MySQL 8, Next.js | ⬜ Unconfirmed |
| ORM and hosting | TypeORM; hosting not decided | ⬜ Unconfirmed |
| Payments | Razorpay | ⬜ Unconfirmed |
| AI approach | Anthropic API, PDFs up to 200 pages | ⬜ Unconfirmed |
| Hearing fields | Add time/session and assigned lawyer | ✅ Confirmed |
| Free AI limit | e.g. 3 docs or 150 pages a month | ⬜ Unconfirmed |
| Personal user without a chamber | Allowed | ⬜ Unconfirmed |
