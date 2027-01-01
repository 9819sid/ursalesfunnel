# LeadOps Intelligence — Implementation Plan (v0.1, for review)

Status: **DRAFT — awaiting owner approval. No feature code has been written.**
Source brief: *LeadOps Antigravity + n8n Build Instructions v1.0 (01 Jan 2027)*.
The referenced "Product Requirements" and "Developer Handover" documents were **not supplied**; where they would decide something, an assumption is stated and listed in §10.

---

## 0. Repository inspection (current state)

| Item | Finding | Impact |
|---|---|---|
| Workspace `s:\Code\Lead Gen` | Empty except this plan and `AGENTS.md` | Greenfield; scaffold in Phase 1 |
| Node.js | v24.14.0 installed | OK (pin `engines` to `>=20`) |
| npm | Blocked by PowerShell execution policy (`npm.ps1`) | Use `npm.cmd`/`pnpm.cmd`, or owner runs `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| git | Not installed / not on PATH | Needed for reviewable phases — **blocking-ish**, see D-01 |
| Remote repo | https://github.com/9819sid/ursalesfunnel — public, currently **empty** (checked 01 Jan 2027) | Push plan + Phase 1 here once git is installed |
| Docker | Not installed | **Decided (D-02):** use a hosted Supabase Cloud *development* project for Postgres/Auth and RLS tests; migrations applied with the Supabase CLI via `npx supabase db push` |

---

## A. Architecture and trade-offs

```mermaid
flowchart LR
  B["Browser (Next.js RSC + client components)"] -->|"session cookie"| API["Next.js server: route handlers + server actions"]
  API -->|"user JWT (RLS enforced)"| DB[("Supabase Postgres + Auth")]
  API -->|"service role (narrow, server-only)"| DB
  API -->|"HMAC-signed dispatch"| N8N["n8n"]
  N8N -->|"HMAC-signed callback"| WH["/api/webhooks/n8n/events"]
  WH --> DB
  N8N --> P["Providers via adapters: data, search, LLM, email, notify (mock by default)"]
```

**Key decisions**

| Decision | Choice | Trade-off |
|---|---|---|
| Repo | Single Next.js (App Router) repo, TypeScript strict | Simple now; extract a separate API service later if load/teams demand |
| Data access | User-scoped Supabase client (RLS) for all user requests; service-role client **only** in webhook handler & jobs, in `lib/db/admin.ts` marked `server-only` | Defense in depth: app-level checks **and** RLS |
| Authorization | App checks (`requireTenantRole`) + RLS policies using `SECURITY DEFINER` helper `has_tenant_role(tenant_id, roles[])` | Duplicated logic, but either layer alone blocks cross-tenant access |
| Tenant context | Tenant slug in URL: `/t/[tenantSlug]/...`; resolved server-side to `tenant_id` + membership on every request | Explicit, bookmarkable, no hidden global state |
| Validation | zod schemas in `lib/validation`, shared by forms, route handlers and n8n contracts | One source of truth for types |
| n8n coupling | Event envelope + HMAC; app never waits on n8n synchronously (returns `run_id`, 202) | Eventual consistency; UI polls/uses Supabase Realtime for status |
| Providers | Adapter interfaces in `lib/providers/*` with `mock` implementations; n8n workflows also have a mock branch (`MOCK_MODE=true`) | Extra code, but runs locally with zero keys |
| ICP versioning | Immutable rows: each edit inserts new `icp_configs` row (`config_key`, `version`) | Runs reproducible against exact version |
| Audit | Append-only `audit_logs` (no UPDATE/DELETE grants), written in the same transaction via Postgres functions | Slightly heavier writes |
| Jobs inside app | None in MVP; scheduling lives in n8n (WF-06, WF-11) | n8n is single point for async; must be monitored |

---

## B. Database ERD and migration plan

Entities follow §4 of the brief; additions are marked **(+)** with reason.

```mermaid
erDiagram
  tenants ||--o{ tenant_memberships : has
  profiles ||--o{ tenant_memberships : has
  tenants ||--o{ invitations : "(+)"
  tenants ||--o{ icp_configs : owns
  tenants ||--o{ campaigns : owns
  icp_configs ||--o{ campaigns : targets
  campaigns ||--o{ research_runs : triggers
  campaigns ||--o{ sequences : has
  sequences ||--o{ sequence_steps : has
  templates ||--o{ sequence_steps : uses
  tenants ||--o{ companies : owns
  companies ||--o{ contacts : employs
  companies ||--o{ leads : becomes
  contacts ||--o{ leads : "primary contact"
  campaigns ||--o{ leads : contains
  leads ||--o{ enrollments : "(+)"
  sequences ||--o{ enrollments : "(+)"
  leads ||--o{ activities : timeline
  leads ||--o{ tasks : has
  leads ||--o{ email_drafts : "(+)"
  tenants ||--o{ evidence : owns
  tenants ||--o{ suppressions : owns
  tenants ||--o{ audit_logs : records
  research_runs ||--o{ workflow_events : "(+)"
```

| Table | Key fields (beyond `id`, `tenant_id`, `created_at`, `updated_at`) | Notes |
|---|---|---|
| tenants | name, slug (unique), website, timezone, status | No `tenant_id` (is the tenant) |
| profiles | id = auth.users.id, full_name, email, platform_role (`platform_admin` \| `none`) | Created by trigger on signup |
| tenant_memberships | user_id, role, status (`active`/`invited`/`disabled`) | unique(tenant_id,user_id) |
| invitations (+) | email, role, token_hash, expires_at, accepted_at | Needed for invite flow |
| icp_configs | config_key, name, version, criteria_json, exclusions_json, weights_json, custom_questions_json, created_by | unique(tenant_id,config_key,version); immutable |
| campaigns | name, icp_config_id, status, owner_id | |
| research_runs | campaign_id, icp_config_id, config_version, status (`queued`/`running`/`completed`/`failed`/`dead_letter`), requested_by, provider, progress_json, n8n_execution_id, attempt, error, started_at, completed_at | |
| workflow_events (+) | event_id (unique), direction (`out`/`in`), event, research_run_id, payload_hash, status, received_at | Idempotency + troubleshooting; payloads redacted |
| companies | normalized_domain, name, website, location_json, industry, size_band, profile_json, summary | unique(tenant_id, normalized_domain) → dedupe |
| contacts | company_id, full_name, title, email, email_normalized, phone, linkedin_url, verification_status, source | unique(tenant_id,email_normalized) where not null |
| evidence | entity_type, entity_id, claim, source_url, source_name, observed_at, retrieved_at, confidence (0–1) | NOT NULL on source_url, source_name, retrieved_at |
| leads | company_id, primary_contact_id, campaign_id, score, score_breakdown_json, status (`new`/`researching`/`review`/`approved`/`rejected`/`enrolled`/`disqualified`), owner_id, reviewed_by, review_reason | unique(tenant_id,campaign_id,company_id) |
| templates (+) | name, channel, subject, body, variables | Referenced by sequence steps |
| sequences / sequence_steps | campaign_id; step: position, channel (`email`/`linkedin`/`call`), delay_days, template_id, task_type, stop_conditions_json | |
| enrollments (+) | lead_id, sequence_id, current_step, status (`active`/`paused`/`stopped`/`completed`), stop_reason, next_due_at | Needed to track sequence state |
| email_drafts (+) | lead_id, step_id, subject, body, fact_refs_json, status (`draft`/`approved`/`sent`/`rejected`), approved_by, approved_at, sent_at | Separates draft → approval → send |
| activities | lead_id, type, actor_id, occurred_at, outcome, metadata_json | Timeline |
| tasks | lead_id, assignee_id, type (`linkedin_connect`/`linkedin_message`/`call`/`other`), due_at, status, outcome, next_action | |
| suppressions | email, domain, reason | check constraint: email or domain present |
| audit_logs | actor_id, action, entity_type, entity_id, before_after_json | Append-only |

**Migration plan** (Supabase CLI, `supabase/migrations/`, forward-only):
1. `0001_core_tenancy.sql` — tenants, profiles, memberships, invitations, helper functions, RLS.
2. `0002_audit.sql` — audit_logs + `log_audit()` function.
3. `0003_crm_core.sql` — icp_configs, campaigns, companies, contacts, evidence, leads, activities.
4. `0004_workflow_bridge.sql` — research_runs, workflow_events.
5. `0005_campaign_ops.sql` — templates, sequences, steps, enrollments, tasks.
6. `0006_email.sql` — email_drafts, suppressions.
Each migration ships with RLS enabled + policies + pgTAP/integration tests. `seed.sql` creates two demo tenants (**Acme Dental Supply**, **Northwind Logistics**) with distinct users and data. No destructive migrations without approval.

---

## C. Tenant isolation and role permission matrix

**Roles (decided, D-04)** — only **LeadOps internal staff** log in during MVP. Customers (tenants) are workspaces managed by staff; **customer logins are out of scope** (a customer portal can be added later by reusing memberships).
- Platform: `platform_admin` (LeadOps staff; can create customer workspaces; **does not bypass RLS** — gets access through explicit memberships, which are audited).
- Workspace roles held by staff per customer: `owner`, `admin`, `manager` (sales leader), `operator` (researcher/SDR), `viewer`. Staff only see customers they are assigned to.

| Capability | owner | admin | manager | operator | viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| View tenant data | ✅ | ✅ | ✅ | ✅ | ✅ |
| Manage members/invites, tenant settings | ✅ | ✅ | ❌ | ❌ | ❌ |
| Edit ICP configs | ✅ | ✅ | ✅ | ❌ | ❌ |
| Start research runs | ✅ | ✅ | ✅ | ✅ | ❌ |
| Create/edit companies, contacts, CSV import | ✅ | ✅ | ✅ | ✅ | ❌ |
| Approve/reject leads | ✅ | ✅ | ✅ | ❌ | ❌ |
| Build campaigns/sequences/templates | ✅ | ✅ | ✅ | ❌ | ❌ |
| Request email drafts, edit drafts | ✅ | ✅ | ✅ | ✅ | ❌ |
| Approve drafts | ✅ | ✅ | ✅ | ❌ | ❌ |
| Send approved email (when enabled) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Complete assigned tasks | ✅ | ✅ | ✅ | ✅ (own) | ❌ |
| Export data | ✅ | ✅ | ✅ | ❌ | ❌ |
| View audit log | ✅ | ✅ | ❌ | ❌ | ❌ |
| Manage suppressions | ✅ | ✅ | ✅ | ❌ | ❌ |

**Enforcement**
- RLS on every customer table: `USING (has_tenant_role(tenant_id, ARRAY[...]))`; write policies use the stricter role sets above.
- `has_tenant_role` is `SECURITY DEFINER`, `STABLE`, fixed `search_path`, reads `tenant_memberships` where `status='active'`.
- Composite FKs `(tenant_id, id)` on child tables so a lead cannot reference another tenant's company.
- Server helper `requireTenantRole(slug, roles)` in every route/server action; returns 404 (not 403) for non-members to avoid tenant enumeration.
- Tests: user of tenant A attempts read/insert/update/delete on every table in tenant B → all denied.

---

## D. Frontend sitemap and page/component plan

```
/login, /auth/callback, /invite/[token]
/select-workspace                       workspace selector
/t/[tenant]/dashboard                   KPIs, runs in progress, tasks due
/t/[tenant]/customers                   (platform_admin) tenant list / settings, members, timezone
/t/[tenant]/research-configs            ICP list → /[configKey] builder + version history/diff
/t/[tenant]/research-runs               list → /[runId] progress, results, errors, retry
/t/[tenant]/companies                   search/filter → /[id] profile, contacts, evidence
/t/[tenant]/leads                       list + review queue → /[id] score breakdown, evidence, timeline, drafts
/t/[tenant]/campaigns                   list → /[id] sequence builder, templates, enrollments
/t/[tenant]/tasks                       task center (mine / team / overdue)
/t/[tenant]/reports                     funnel, conversion, outreach, replies, meetings
/t/[tenant]/settings                    members, invitations, suppressions, audit log
```
The brief's `app/(dashboard)/{...}` folders map to `app/(dashboard)/t/[tenant]/{...}`.

**Shared components**: `AppShell`, `WorkspaceSwitcher`, `DataTable` (server pagination/filter), `StatusBadge`, `ScoreBreakdown`, `EvidenceList` (source link, name, retrieved date, confidence), `ActivityTimeline`, `RoleGate`, `ConfirmDialog`, `EmptyState`, `CsvImportWizard`, `CriteriaEditor`, `SequenceStepEditor`, `DraftEditor`.

---

## E. API routes and contracts

Mutations use server actions or route handlers; all inputs zod-validated; error shape:
`{ "error": { "code": "FORBIDDEN|NOT_FOUND|VALIDATION_FAILED|CONFLICT|RATE_LIMITED|INTERNAL", "message": "...", "details": {} } }`

| Method & path | Role | Purpose |
|---|---|---|
| POST `/api/tenants` | platform_admin | Create tenant + owner invite |
| POST `/api/t/[tenant]/invitations` | owner/admin | Invite member |
| POST `/api/t/[tenant]/icp-configs` | ≥manager | Create config or new version |
| POST `/api/t/[tenant]/imports/companies` | ≥operator | CSV validate (dry-run) / commit |
| POST `/api/t/[tenant]/research-runs` | ≥operator | Create run → 202 `{ run_id, status:"queued" }` |
| POST `/api/t/[tenant]/research-runs/[id]/retry` | ≥operator | Retry failed run |
| POST `/api/t/[tenant]/leads/[id]/review` | ≥manager | `{ decision: approve\|reject\|request_research, reason }` |
| POST `/api/t/[tenant]/leads/[id]/drafts` | ≥operator | Request AI draft (async) |
| POST `/api/t/[tenant]/drafts/[id]/approve` | ≥manager | Approve draft |
| POST `/api/t/[tenant]/drafts/[id]/send` | ≥manager | Send (disabled unless `EMAIL_SEND_ENABLED=true` and approved and not suppressed) |
| POST `/api/t/[tenant]/enrollments` | ≥manager | Enroll leads in sequence |
| PATCH `/api/t/[tenant]/tasks/[id]` | assignee/≥manager | Outcome, next action |
| POST `/api/integrations/n8n/dispatch` | internal only | Not browser-callable; dispatch is a server module `lib/n8n/dispatch.ts`. Route kept only for admin re-dispatch (platform_admin) |
| POST `/api/webhooks/n8n/events` | n8n (HMAC) | Callback receiver |

Full request/response examples will live in `docs/api-contracts.md` (Phase 1 creates it, each phase extends it).

---

## F. n8n workflow catalogue and event contracts

Workflows WF-01…WF-11 as in the brief. Each is exported to `n8n/workflows/WF-XX-name.json` and has a mock branch.

**Transport & security**
- App → n8n: `POST {N8N_WEBHOOK_BASE_URL}/leadops/{event}` with headers `X-LeadOps-Timestamp`, `X-LeadOps-Signature: sha256=HMAC(N8N_DISPATCH_SECRET, timestamp + "." + rawBody)`. n8n verifies in the first Code node.
- n8n → app: `POST /api/webhooks/n8n/events`, same scheme with `N8N_CALLBACK_SECRET` (separate secret). Reject if |now − timestamp| > 300 s, signature mismatch (constant-time compare), schema invalid, or `tenant_id` ≠ stored run's tenant.
- Idempotency: `event_id` unique in `workflow_events`; duplicate → 200 `{ "duplicate": true }`, no side effects. Record writes use upserts on natural keys (normalized_domain, email_normalized).

**Envelope (all events)**
```json
{ "event": "string", "event_id": "uuid", "tenant_id": "uuid", "occurred_at": "ISO-8601",
  "correlation_id": "uuid (research_run_id or enrollment_id)", "n8n_execution_id": "string|null",
  "data": {} }
```
(The brief's flat examples are preserved as the `data` contents; flat vs enveloped is decision D-09.)

| Event | Direction | Key data |
|---|---|---|
| `research.run.requested` | out | research_run_id, campaign_id, icp_config_id, icp_config_version, actor_user_id |
| `research.run.progress` | in | status `running`, progress `{stage, done, total}` |
| `research.run.completed` | in | result_summary, records[] (companies, contacts, evidence, scores) |
| `research.run.failed` | in | error `{code, message, retryable}` |
| `lead.draft.requested` / `lead.draft.completed` | out / in | lead_id, step_id → subject, body, fact_refs[] (evidence ids) |
| `enrollment.created` | out | enrollment_id, sequence snapshot, tenant timezone |
| `sequence.step.due` | in | enrollment_id, step_id, channel → app creates draft request or task |
| `email.event` | in | type `reply|bounce|opt_out|delivered`, message_id → stop/pause enrollment, add suppression |
| `digest.requested` | out (or n8n schedule) | tenant_id → n8n pulls summary via read-only app endpoint |

**Record rules**: every research record must include evidence `{claim, source_url, source_name, retrieved_at, confidence}`; records failing this are stored as `unverified` and never auto-approved. Retries: n8n max 3 with exponential backoff; after that → `research.run.failed` with `retryable:false` → run `dead_letter`, visible in UI.

---

## G. Testing, deployment, secrets and observability

**Testing**
| Layer | Tool | Coverage target |
|---|---|---|
| Unit | Vitest | validation schemas, scoring, dedupe/normalization, HMAC, idempotency |
| DB / RLS | Vitest + supabase-js against local Supabase (or pgTAP) | Every table × role × cross-tenant CRUD |
| API | Vitest route-handler tests | authz (401/404/403), callback auth, duplicate events |
| E2E | Playwright | login → select workspace → start mock run → review lead → approve draft (send disabled) |
| Static | ESLint, `tsc --noEmit`, `npm audit`, secret scan (gitleaks) | CI gate |

**Environments**: local (Supabase CLI + mock n8n), staging, production. Hosting assumption: Vercel + Supabase Cloud + n8n (cloud or self-hosted) — D-06.

**Secrets (`.env.example`, names only)**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `N8N_WEBHOOK_BASE_URL`, `N8N_DISPATCH_SECRET`, `N8N_CALLBACK_SECRET`, `N8N_MODE` (`mock|live`), `EMAIL_SEND_ENABLED` (default `false`), `APP_BASE_URL`. Provider keys live in n8n credentials, not the app, unless an adapter runs app-side.

**Observability**: structured JSON logs with `tenant_id`, `correlation_id`, `event_id`; n8n execution IDs on runs; error tracking (Sentry, optional); admin view of `workflow_events` with redacted payloads; provider usage/cost counters per tenant (Phase 7).

---

## H. Phased backlog

| Phase | Scope (brief prompt) | Depends on | Acceptance criteria |
|---|---|---|---|
| **1 Secure foundation** (M1) | Scaffold Next.js/TS/Tailwind/shadcn, Supabase Cloud dev project, migrations 0001–0002, staff auth (password + magic link + Google OAuth), customer-workspace creation, memberships, roles, invitations, workspace selector, app shell, seed two tenants, RLS + isolation tests, README, `.env.example`, docs skeleton | D-01, D-02 | `lint`, `typecheck`, `test` green; user in tenant A cannot read/write any tenant B row (tests); non-member gets 404; no service-role key in client bundle (build check) |
| **2 CRM core** (M2) | ICP builder + versioning, companies, contacts, leads, evidence, CSV import (dry-run + commit), dedupe, lead list/detail, activity timeline, audit | 1 | New ICP edit creates version N+1; duplicate domain/email merges not duplicates; every mutation writes audit row |
| **3 n8n bridge** (M3) | dispatch module, callback endpoint, zod event schemas, HMAC, idempotency, run state machine, execution IDs, retries, mock n8n (local stub + WF-01..04 mock exports) | 2 | Replaying a callback creates no duplicates; bad signature/stale timestamp/tenant mismatch rejected (tests); failed run visible and retryable |
| **4 Research UI** (M4) | Run create/monitor, evidence display, score breakdown, review queue, approve/reject | 3 | Lead without sourced evidence cannot be auto-approved; review writes reviewer+reason+audit |
| **5 Campaigns & tasks** (M5) | Templates, sequence builder, enrollment, stop rules, task center, LinkedIn/call tasks, WF-06/08/09/10 | 4 | Reply/bounce/opt-out stops enrollment; LinkedIn/call produce tasks only |
| **6 Email drafting** (M5) | Draft request/response (WF-05/07), editor, approval, suppression check, send action (disabled) | 5 | Send impossible unless approved + not suppressed + `EMAIL_SEND_ENABLED` |
| **7 QA & handover** (M6) | Reports, security review, WF-11 digest, docs, deploy guide, backup/restore, cost tracking | 6 | All checks green; handover checklist in brief §11 complete |

---

## Test plan (Phase 1 detail)
1. Migrations apply cleanly from empty DB; `seed.sql` loads.
2. For each role × each Phase-1 table: allowed ops succeed, disallowed ops fail.
3. Cross-tenant: tenant-A owner cannot select/insert/update/delete tenant-B rows (expect 0 rows / RLS error).
4. Membership `disabled` → loses access immediately.
5. Invitation token single-use, expires, hashed at rest.
6. `audit_logs` cannot be updated or deleted by any app role.
7. Build artifact scan: `SUPABASE_SERVICE_ROLE_KEY`, `N8N_*_SECRET` absent from `.next/static`.

---

## 10. Unresolved decisions / assumptions

| ID | Question | Assumption if no answer | Blocks |
|---|---|---|---|
| D-01 | ~~Install git~~ | **Resolved:** no local git; push to `9819sid/ursalesfunnel` via the Antigravity GitHub plugin (`gh api`), one commit per phase | — |
| D-02 | ~~Local Docker vs Supabase Cloud~~ | **Resolved:** Supabase Cloud dev project (no Docker). Owner creates project and supplies URL + anon key + service-role key via local `.env.local` (never committed) | Phase 1 RLS tests need the project |
| D-03 | Supply the Product Requirements / Developer Handover docs | Proceed from this brief only | Scope accuracy |
| D-04 | ~~Roles / who logs in~~ | **Resolved:** internal staff only; role set as in §C; customer logins deferred | — |
| D-05 | ~~Auth methods~~ | **Resolved:** email + password, magic link, and Google OAuth. Google requires owner to create an OAuth client in Google Cloud and paste it into Supabase Auth settings; UI hides the Google button until `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` | Google login only |
| D-06 | Hosting: Vercel + Supabase Cloud; n8n Cloud or self-hosted? | Vercel + Supabase Cloud + self-hosted n8n | Phase 3 deploy, 7 |
| D-07 | Data providers (Apollo/ZoomInfo/other) and confirmed data-use rights | Mock only | Live research |
| D-08 | Email provider (Gmail/M365 OAuth vs SendGrid/Postmark) and per-tenant sending domains | Undecided; send disabled | Phase 6 live send |
| D-09 | n8n payload: enveloped (`data`) vs flat as in brief examples | Enveloped | Phase 3 |
| D-10 | Default scoring model: weights 0–100, hard exclusions → `disqualified`, review threshold? | Score 0–100, review ≥ 60 | Phase 2/4 |
| D-11 | CSV import column spec | name, website/domain, city, region, country, industry, employees, contact name/title/email/phone/linkedin | Phase 2 |
| D-12 | Data retention, GDPR/CCPA deletion requests, region of data storage | Soft-delete + hard-delete job later; EU/US region TBD | Phase 7 |
| D-13 | LLM provider for summaries/drafts | Mock; adapter ready for any | Phase 4/6 |

---

**Next step:** D-02, D-04, D-05 resolved (01 Jan 2027). Code is pushed via the GitHub plugin (no local git). Awaiting explicit owner approval of this plan; then I implement **Phase 1 only**.
