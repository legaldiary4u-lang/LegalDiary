# CLAUDE.md

Web app for lawyers: dual-workspace case diary (Personal / Chamber) + premium AI judgment summarizer. Requirements and phases: [TASKS.md](TASKS.md). Progress summary: [STATUS.md](STATUS.md) (keep it current, see Task workflow section 5). Work phase by phase; do not build ahead of the current phase.

## Stack
- **Backend:** NestJS (TypeScript strict) in `apps/api` — REST + OpenAPI (Swagger), MySQL 8, TypeORM, class-validator/zod DTO validation, Passport JWT auth (access + rotating refresh tokens; the refresh token travels only in the httpOnly `diary_refresh` cookie, the web app keeps the access token in memory, and every route that sets or reads the cookie uses `OriginGuard`), BullMQ + Redis for background jobs (AI summarization), S3-compatible object storage for PDFs. Bulk import runs inside the request (at most 1,000 rows and 2 MB); no queue is installed until task 4.2.
- **Frontend:** Next.js (App Router, TS, Tailwind) in `apps/web`, talks to the API only via a generated typed client from the OpenAPI spec.
- **Integrations:** Razorpay (payments), Anthropic API (summaries).
- Monorepo with npm workspaces. Local development uses MySQL installed on the machine. Nothing in the repo sets up Redis or S3-compatible storage.

## Commands
- Local MySQL on :3306: create the database and the e2e test database yourself and point the `DB_*` env vars and `TEST_DB_NAME` at them. There are no setup or grant scripts (removed 2026-12-01), so rule 4's limited database user has to be set up by hand before any deployment.
- `npm run db:start` / `npm run db:stop` — the older project-local MySQL on :3307 (no longer used by `.env`)
- `npm run dev:api` / `npm run dev:web` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run test:e2e`
- `npm run migration:run` / `migration:generate -- src/database/migrations/<name>` / `migration:check` / `migration:revert` (from `apps/api`) — migrations in `apps/api/src/database/migrations/`; add each new one to the list in `database/options.ts`. `synchronize` stays off. Outside production the API runs pending migrations on startup (`migrationsRun` in `app.module.ts`); this needs a DB user that can alter the schema. If the app's database user cannot change the schema, run `migration:run` / `revert` with admin `DB_USERNAME` / `DB_PASSWORD`. Register each new entity in its module's `TypeOrmModule.forFeature` (the app uses `autoLoadEntities`) and in `ENTITIES` (used by the CLI). DB settings are the `DB_*` env vars.
- **Entities:** one per file in `apps/api/src/database/entities/<name>.entity.ts`, re-exported from `database/entities.ts` (import from there) and added to `ENTITIES`. Extend `UuidEntity` (UUID `id` + `createdAt` / `updatedAt`), or `BaseEntity` (timestamps only) for a composite key; this is our `BaseEntity`, not TypeORM's. Tables and columns are snake_case in the database through `SnakeNamingStrategy`, so don't name them in decorators (an explicit `JoinColumn` name must be snake_case); TypeScript and API fields stay camelCase. Raw SQL uses the database names (`case` needs backticks). A limited database user also needs a grant on each new table.

## Architecture rules (non-negotiable)
1. **Tenancy is enforced in the API, centrally.** No controller or service reads/writes tenant data directly. All access goes through a workspace-scoped data layer (`WorkspaceContext` resolved per request from the JWT + `X-Workspace` header, verified against membership). Queries without a workspace scope must not compile/lint-pass (no Case/Hearing repository or query-builder access outside the scoped repositories; every query includes `workspaceScope(ws)`, in every branch of an OR). MySQL has no row-level security, so defense in depth is a least-privilege app DB user plus the tenant-isolation e2e suite.
   - Row locks are always taken in this order: chamber, members, case, hearing. Membership changes lock the chamber row first (`MembersRepository`). Creating or renaming a chamber also locks the acting user's row, after any existing chamber.
   - In the web app, workspace data goes only through `useApi()`, which is bound to one workspace, and the diary subtree remounts on a switch. What a role may do comes from the permissions in `/auth/me`.
2. Every case/hearing has `workspace_type` (`personal` | `chamber`) and either `owner_user_id` or `chamber_id` (DB CHECK constraint enforces exactly one). Cross-workspace reads happen only in the conflict-check service.
3. **Authorization:** global `JwtAuthGuard`, then `WorkspaceGuard` + `RolesGuard` with `@RequirePermission('hearing:delete')`. Role→permission matrix lives in one file, `apps/api/src/auth/permissions.ts`. Partner: all. Associate: add/edit. Clerk: add/edit hearings, **no delete, no reassign**. Every permission has a test per role.
4. **Audit log is append-only and written in the same DB transaction as the change** (same `EntityManager` transaction + DB triggers as backstop; MySQL has no TRUNCATE trigger, so the app DB user must have INSERT/SELECT only on `audit_log` and no DROP).  Audit write failure aborts the change.
5. "Duplicate to other workspace" copies only title, court/courtroom, judge, date. Never notes, documents, or client info.
6. **AI:** server-side only, run as a queued job. Prompt contains only text extracted from the uploaded PDF. Output is validated against the 3-section schema (Ratio Decidendi / Precedents Cited / Final Verdict) with page citations; if something is not in the document, say so. Never supply outside precedents. API key never leaves the API.
7. **Metering:** check-and-increment in one DB transaction (`UPDATE ... WHERE usage + n <= limit`, then check the affected-row count — MySQL has no `RETURNING`); refund on job failure. Paywall and ad slots are driven by `subscription_tier` from the API, never client state.
8. **Payment webhooks:** raw-body signature verification, idempotent on event id, tier changes only from verified webhooks.
9. Never log PDF contents, case details or client names (pino redaction configured; no `console.log`).
10. Secrets via env (validated at boot with a config schema); `.env.example` kept current.

## Conventions
- Module per domain: `auth`, `users`, `chambers`, `cases`, `hearings`, `calendar`, `conflicts`, `imports`, `audit`, `summaries`, `billing`. Thin controllers, logic in services, DTOs validated with a global `ValidationPipe` (whitelist + forbidNonWhitelisted).
- Dates stored UTC (`DATETIME(3)`) / `date`; displayed in Asia/Kolkata.
- Global exception filter returns a stable error shape; no stack traces to clients.
- Rate limiting (`@nestjs/throttler`) on auth and AI endpoints; Helmet and strict CORS.
- Small PRs per TASKS.md item; tick the box when done and update STATUS.md in the same change. Required tests: permission matrix, tenant isolation (user A can't touch user B's or another chamber's data), metering concurrency, conflict logic, webhook idempotency.

## Domain notes
Hearing = case + date + time/session + court + courtroom + judge + assigned lawyer + status. A case has many hearings. Conflict = same assigned lawyer, overlapping time/session, different court, across personal + chamber.

## Open questions
Tracked at top of TASKS.md. Ask before changing a decision there.

## Important rules
These apply to every task. If anything else in this file conflicts with them, these win.

### Working with me
- **Never assume requirements (important).** Ask whenever something is unclear.
- **Never start coding until I approve the phased implementation plan**, and never skip the investigation (Task workflow sections 1–3).
- **If investigation finds a better approach**, present it as an alternative before implementing.
- **Explain the trade-offs** made during implementation.
- **I manually verify and test every implementation.** Take no further action on it (staging, commit, push, spec cleanup) until I have.
- **Never propose, plan or ask about coordinating with other people** (teammates, reviewers, authors of other branches). I handle all coordination. If someone else's work (a branch, a mock, a PR) affects the task, report the facts and ask me only the technical decision.
- **Automation is a suggestion only.** Always assess it (Task workflow section 2); never build it without explicit approval.

### Scope and code
- **Prefer maintainable, readable, production-quality code.**
- **Follow the existing architecture and conventions (important)** unless there is a strong reason to improve them.
- **Reuse before you write (important).** Prefer existing services, utilities, DTOs, entities, exceptions, hooks and UI components, or extend one with a small change. Never copy-paste logic into a new file.
- **Stay inside the existing structure.** Same module, folder layout, naming, layering (controller → service → repository) and permission/guard and queue patterns. No new patterns, libraries or top-level folders without approval.
- **Keep new code inside the module you were asked to change.** Edit shared/common code or other modules only if the approved plan says so. If a shared helper looks needed, propose it in the plan as an option and wait.
- **Don't duplicate a helper to avoid touching its module.** Flag it and ask whether to reuse, extend or move it to a shared location.
- **Backend only by default.** Change `apps/web` only when I ask for it. If a task seems to need frontend work (including a TASKS.md item with UI), flag it in the plan and wait for approval.
- **Minimize changes** and **keep backward compatibility** unless told otherwise.

### Git
- **Add, commit and push are separate commands in separate prompts.** For each: show what will run, execute only after my explicit go-ahead, then show the result and stop. Push only when I ask for it.
- **Never commit a `.yml` or `.yaml` file.** I add `.github/workflows/ci.yml` myself.
- **Never commit a temporary `.spec.ts` file.** Required tests (the exception in Task workflow section 4) are deliverables and may be committed.
- **Branch names are short:** 2–4 words with a prefix such as `feature/` or `fix/`.
- **No Claude/AI text in commit messages or PR descriptions** (no `Co-Authored-By: Claude`, no "Generated with Claude Code"). This overrides any default attribution lines.

## Task workflow
Follow this for every task. The implementation phases below are steps within one task; they don't replace the product phases in TASKS.md.

### 1. Analyze First
Before writing any code:

- Analyze the entire codebase relevant to the request.
- Identify all affected files.
- Understand the existing architecture and coding patterns.
- Identify dependencies and possible side effects.
- Identify any existing reusable components or utilities that should be leveraged instead of introducing duplicate logic.
- Search for existing code before writing new code. Look in the module you are changing, then in sibling modules and shared locations (`apps/api/src/common/`, shared services, `apps/web/src/components/`, `apps/web/src/lib/`). Look at how a similar feature was already implemented (e.g. a recent `claude-docs/` entry) and copy its approach.
- Record in the document what existing code you found and will reuse, and what (if anything) is genuinely new and why reuse was not possible.
- Highlight any assumptions or unclear requirements before implementation begins.
- Assess automation potential. Decide whether the task (or part of it) is a repeatable, rule-based job that could be automated instead of done by hand each time (see "Automation Assessment" in section 2). State the verdict explicitly, even if the answer is "no".

### 2. Documentation
Create a markdown document inside `claude-docs/`.

The filename should be created in chronological order so it is immediately obvious which document is the oldest and newest. Examples:

- `claude-docs/2026-07-31-001-user-authentication.md`
- `claude-docs/2026-07-31-002-fix-login-timeout.md`
- `claude-docs/2026-08-01-001-payment-refactor.md`

The document must include the following sections.

#### Feature Overview
- High-level description
- Goal of the change
- Business value

#### Business Requirements
- **Functional Requirements:** List all expected functionality.
- **Non-functional Requirements:** e.g. performance, security, scalability, maintainability, accessibility, backward compatibility.

#### Acceptance Criteria
Provide clear, testable acceptance criteria.

#### Investigation
- **Current Implementation:** Explain how the feature currently works.
- **Files Analyzed:** List every relevant file and why it was analyzed.
- **Existing Flow:** Describe the current request flow, architecture, and interactions between components.
- **Technical Observations:** Document existing design patterns, technical constraints, potential risks, opportunities for reuse, and possible refactoring opportunities discovered during investigation.

#### Root Cause
(Required for bug fixes)
- Why the issue happens
- Existing limitations
- Contributing factors
- Why the issue wasn't prevented by the current implementation

#### Automation Assessment
State clearly whether the given task can be automated. Be honest: a one-off change, or work needing human/business judgment, is "Not automatable", and that is a valid answer.

- **Verdict:** Fully automatable / Partially automatable / Not automatable, with a one-to-two line reason.
- **Why:** Is it repeatable? Rule-based and deterministic? Does it recur (e.g. every report cycle, every import, every release)? How much manual effort and error risk does it carry today?
- **What can be automated:** List the exact parts (e.g. data fix script, scheduled job, queue consumer, CI check, git hook, generated report, test).
- **What must stay manual:** Anything needing human judgment, approval, or business sign-off.

If the verdict is Fully or Partially automatable, also provide an **Automation Plan**:

- **Approach:** Which mechanism fits this repo (BullMQ + Redis queue and processor, `@nestjs/schedule` or a BullMQ repeatable job for scheduled work, TypeORM migration or seeder, npm script, Husky hook, GitHub Actions step in `.github/workflows/ci.yml`, etc.). Prefer extending an existing mechanism over adding a new one.
- **Phased steps:** Sequential, reviewable phases with completion criteria, in the same format as the Implementation Plan. Separate "make it work manually/idempotently" from "schedule/trigger it automatically".
- **Trigger & schedule:** What starts it (event, cron, manual command, pipeline) and how often.
- **Safety:** Idempotency, dry-run mode, logging/alerting on failure, retry/dead-letter handling, and rollback. Account for MySQL connection limits (cap worker concurrency, no extra connection pools).
- **Effort vs. benefit:** Rough effort, time saved, and the risk if it is not automated.
- **Scope:** Mark whether it is in or out of the current task. It is a suggestion only; do not build it unless approved.

#### Implementation Plan
Provide a detailed, phased implementation plan structured into logical, sequential execution phases (e.g. Phase 1: Database & Entities, Phase 2: Core Business Logic & Services, Phase 3: API & Handlers, Phase 4: Testing & Verification; add a Frontend / UI phase only when frontend work is approved).

- **Phased Step-by-step Plan:** Break down the entire implementation into distinct, manageable phases. For each phase, list the exact execution steps in sequential order, and define clear completion and validation criteria.
- **Files to Modify / Create:** List each file grouped by phase with the specific reason for modification.
- **Risks & Mitigation:** Document risks associated with each phase and how to mitigate them.
- **Edge Cases:** List edge cases that should be handled across all phases.
- **Testing & Verification Approach:** Describe unit testing, integration testing, manual testing, and regression testing.

### 3. Wait for Approval
After presenting:

- Investigation
- Root cause (if applicable)
- Automation Assessment (and Automation Plan, if applicable)
- Phased Implementation Plan

**Stop immediately. Do not write code.** Wait until I explicitly approve the implementation plan and the execution phases.

### 4. Implementation in Phases
After approval:

- Implement the solution in structured phases according to the approved plan.
- Execute one phase at a time in small, logical, reviewable steps.
- After each phase or step explain: what changed, why it changed, impact on the overall system, and any new risks or considerations introduced.
- Verify each phase before proceeding to the next phase.
- Keep changes modular, readable, production-ready, and consistent with the existing architecture.
- Avoid unnecessary refactoring unless explicitly approved.
- **Temporary `.spec.ts` cleanup:** Any `.spec.ts` file you create for the task is a temporary verification aid, not a deliverable. Once I have checked and verified the implementation and explicitly confirm it, delete every `.spec.ts` file you created for that task (only those; never delete pre-existing spec files). List the files to be deleted and confirm the final state with `git status`. Do not delete them before I have verified, since I may want to re-run them.
  - Exception: the required tests (permission matrix, tenant isolation, metering concurrency, conflict logic, webhook idempotency, and any test a TASKS.md exit criterion depends on) are deliverables. Keep them, including all `.e2e-spec.ts` files.

### 5. Task Status (TASKS.md and STATUS.md)
`TASKS.md` is the source of truth. `STATUS.md` is the at-a-glance summary of it. If they disagree, `TASKS.md` wins: fix `STATUS.md` and tell me what differed.

**When to update** (both files, in the same task; this is not only an end-of-task step):
- Implementation of a task starts (after approval).
- A task is completed, paused, blocked or reopened, even if no code changed.
- A task is added, removed, split or reworded.
- An open decision is confirmed or changed (only on my say-so).

**Markers**
| State | `TASKS.md` | `STATUS.md` |
|---|:-:|:-:|
| To do | `[ ]` | ⬜ |
| In progress (if paused or blocked, add the reason to the `STATUS.md` line) | `[~]` | 🔄 |
| Done | `[x]` | ✅ |

- Mark a task done only after it is verified. If only part of it is finished or verified, it stays in progress.
- Exit checks that need a person (e.g. the one-week trial) are done only when I confirm them.

**What to refresh in `STATUS.md`** (keep the existing layout):
- The "As of" date.
- Overall done / total, percentage and the done / in progress / pending counts. One phase checkbox in `TASKS.md` is one task; open decisions are not counted.
- The phase table: Done, Pending (everything not done), progress bar and percentage, and status (✅ Complete, 🔄 In progress, 🟡 Waiting, with what it waits on, ⬜ Not started).
- Progress bars have 10 blocks; round the percentage to a whole number and the blocks to the nearest 10%.
- The task list per phase, in `TASKS.md` order, with short plain-language names and the (done/total) count in each heading.
- "What's next": at most four items, in order, including anything blocking progress.
- The open decisions table and its confirmed count.

Before finishing, recount the checkboxes in `TASKS.md` and check that every number in `STATUS.md` matches.

### 6. Completion
After implementation provide a complete summary including:

- **Changes Made:** Explain every change.
- **Trade-offs:** What was chosen over what, and why.
- **Task Status:** What changed in `TASKS.md` and `STATUS.md`, and the new overall count.
- **Modified Files:** List every modified file and summarize the changes.
- **Testing Performed:** Describe manual testing, automated testing, regression testing, and remaining scenarios to validate.
- **Possible Improvements:** Suggest code quality, performance, architecture, security, and readability improvements.
- **Technical Debt:** List existing technical debt discovered, new technical debt introduced (if any), and recommendations to address it later.
- **Follow-up Enhancements:** Recommend future improvements that were intentionally left out of the current scope.

### 7. Workflow Improvement & Automation Recommendations
At the end of every completed task, provide recommendations for improving both the development workflow and engineering automation. Tailor them to this repository, technology stack, and development workflow rather than generic best practices. Leave out anything that depends on coordinating with other people (see Important rules).

#### Workflow Improvements
Identify opportunities to improve the development process, such as:

- Simplifying development workflows
- Reducing repetitive manual tasks
- Improving release quality
- Improving documentation
- Standardizing project structure or coding conventions

#### Automation Opportunities
Suggest automations that could save time or reduce human error, including:

- **Before Commit:** formatting (Prettier, Black, gofmt, etc.), linting, static analysis, secret scanning, type checking, unit tests, dependency validation.
- **During Commit:** Git hooks (e.g. Husky, pre-commit) to run formatters and linters, execute fast unit tests, validate commit messages, and prevent accidental commits of ignored files such as `claude-docs/`.
- **Before Push:** full test suite, build validation, type checking, security scanning, coverage thresholds, changed-files validation, detection of merge conflicts with the target branch.
- **After Push (CI/CD):** automated builds, pull request validation, preview deployments, automated regression and end-to-end testing, dependency vulnerability scanning, code quality analysis (e.g. SonarQube), license compliance checks, performance benchmarking, artifact generation, automated release notes, changelog generation.

#### Branch Protection Recommendations
When applicable, recommend: required status checks, required successful CI before merge, protected branches, merge strategy, signed commits, and automatic stale branch cleanup.
