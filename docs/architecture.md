# Architecture — LeadOps Intelligence

## System layers
1. **Frontend & Application Backend (Next.js App Router, TypeScript)**
   - UI routes under `/login`, `/select-workspace`, `/invite/[token]`, and `/t/[tenant]/...`.
   - Server Actions and Route Handlers own business rules, input validation (`zod`), tenant authorization, and audit orchestration.
2. **System of Record (Supabase PostgreSQL + Auth)**
   - PostgreSQL holds all customer workspaces, staff profiles, memberships, invitations, and append-only audit logs.
   - Row Level Security (RLS) is enabled on every table. Normal application requests use the user-scoped Supabase client (`lib/supabase/server.ts`) with the anon key + session cookie so PostgreSQL enforces tenant and role boundaries independently of application code.
   - `lib/db/admin.ts` (`server-only`) is reserved strictly for signed n8n callbacks (Phase 3+) and dev scripts.
3. **Workflow Orchestration (n8n — Phase 3+)**
   - Asynchronous research, enrichment, scoring, drafting, scheduling, and notifications. Never acts as the CRM database or browser-facing backend.

## Tenant isolation model (defense in depth)
- **URL scoping:** Every tenant screen and API lives under `/t/[tenant]/...`.
- **Session refresh (`proxy.ts`):** Refreshes the Supabase cookie and redirects anonymous users to `/login`. Authorization is never delegated to the proxy.
- **Server-side verification (`lib/permissions/tenant.ts`):** `getTenantContext(slug)` verifies the authenticated user via `supabase.auth.getUser()`, resolves the non-archived tenant, and confirms an active row in `tenant_memberships`. Non-members receive `404` to prevent tenant enumeration.
- **Database RLS (`supabase/migrations/20270101000001_core_tenancy.sql`):**
  - `SECURITY DEFINER` helpers (`is_platform_admin()`, `has_tenant_role()`, `is_tenant_member()`, `shares_tenant_with()`) avoid recursive policy checks.
  - `platform_admin` can create workspaces via `create_tenant()` RPC (and becomes the initial owner), but does **not** bypass RLS on workspaces they are not a member of.
  - Deferred constraint trigger `tenant_memberships_keep_owner` guarantees a workspace never loses its last active owner.
  - Column-level `GRANT UPDATE (...)` prevents privilege escalation (e.g. users cannot edit their own `profiles.platform_role`).
- **Append-only audit log (`supabase/migrations/20270101000002_audit.sql`):**
  - Triggers record changes to `tenants`, `tenant_memberships`, and `invitations` while stripping `token_hash`.
  - Authenticated roles have `SELECT` (owner/admin only) and zero write privileges; a `BEFORE UPDATE` trigger blocks mutations even from privileged writers.
