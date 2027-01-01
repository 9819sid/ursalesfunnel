# Architecture Decisions — LeadOps Intelligence

| ID | Date | Decision | Rationale |
|---|---|---|---|
| ADR-01 | 2027-01-01 | Single Next.js App Router repository (TypeScript strict + Tailwind v4) | Keeps frontend, server actions, API routes, and shared `zod` validation in one reviewable repo during MVP. |
| ADR-02 | 2027-01-01 | Hosted Supabase Cloud dev project instead of local Docker | Docker is not installed on the development workstation; migrations stay forward-only under `supabase/migrations/` and apply via `supabase db push`. |
| ADR-03 | 2027-01-01 | Staff-only authentication in MVP; customer logins deferred | LeadOps operators manage customer workspaces internally. `tenant_memberships` supports adding customer portal users later without schema changes. |
| ADR-04 | 2027-01-01 | Auth methods: password, magic link, and optional Google OAuth | Google OAuth button is feature-flagged (`NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`) so the app runs cleanly before Google Cloud OAuth credentials are configured. |
| ADR-05 | 2027-01-01 | URL-scoped tenant context (`/t/[tenant]/...`) + dual enforcement (app + RLS) | Explicit tenant context on every request; non-members get `404` to avoid enumeration; PostgreSQL RLS independently enforces isolation. |
| ADR-06 | 2027-01-01 | Hashed single-use invitation tokens via `accept_invitation()` RPC | Only SHA-256 hex digest is stored in `public.invitations`; raw token is shown once to the inviter and verified inside Postgres with `pg_catalog.sha256`. |
| ADR-07 | 2027-01-01 | Next.js 16 `proxy.ts` convention for session refresh | Next.js 16 deprecates `middleware.ts` in favour of `proxy.ts`. Used strictly for session cookie refresh and login redirects, never for tenant authorization. |
