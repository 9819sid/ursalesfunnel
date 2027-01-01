# LeadOps Intelligence

Multi-tenant B2B lead-generation CRM built with Next.js (App Router, TypeScript, Tailwind CSS) and Supabase PostgreSQL/Auth. Workflow orchestration (research, enrichment, scoring, drafting, scheduling) will connect via n8n in Phase 3+.

> **Current milestone:** Phase 2 — CRM core (M2). Versioned ICP builder, deduplicated companies & contacts, CSV import validation, sourced evidence, leads and activity timelines are live. n8n connects in Phase 3.

## Prerequisites
- Node.js `>= 20`
- A hosted **Supabase Cloud** development project (https://supabase.com/dashboard)

## Local setup

1. **Install dependencies**
   ```powershell
   npm install
   ```
   *(On Windows PowerShell with restricted script execution, use `npm.cmd install` or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.)*

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Supabase Cloud project values from **Project Settings → API**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=false
   SEED_USER_PASSWORD=<at-least-12-characters>
   ```
   Never commit `.env.local`.

3. **Apply database migrations**
   Link your Supabase Cloud dev project once, then push forward-only migrations:
   ```powershell
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npm run db:push
   ```

4. **Seed two demo customer workspaces**
   ```powershell
   npm run db:seed
   ```
   Creates two isolated workspaces (**Acme Dental Supply** and **Northwind Logistics**) and 8 staff accounts (using `SEED_USER_PASSWORD`):
   - `admin@leadops.local` — `platform_admin` (owner of both workspaces)
   - `acme.owner@leadops.local`, `acme.admin@leadops.local`, `acme.operator@leadops.local`, `acme.viewer@leadops.local` — Acme Dental only
   - `northwind.owner@leadops.local`, `northwind.viewer@leadops.local` — Northwind Logistics only
   - `unassigned@leadops.local` — no workspaces (for testing invites)

5. **Run the app**
   ```powershell
   npm run dev
   ```
   Open http://localhost:3000/login.

### Enabling Google OAuth (optional)
1. Configure a Google OAuth client in Google Cloud with callback `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Enable **Google** under **Supabase → Authentication → Providers** and paste the client ID/secret.
3. Add `http://localhost:3000/auth/callback` under **Authentication → URL Configuration → Redirect URLs**.
4. Set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` in `.env.local` and restart `npm run dev`.

## Verification commands

| Check | Command |
|---|---|
| ESLint | `npm run lint` |
| Strict TypeScript | `npm run typecheck` |
| All tests (unit + RLS when `.env.local` is set) | `npm test` |
| RLS / tenant-isolation tests only | `npm run test:rls` |
| Production build | `npm run build` |
| Client bundle secret-leak check | `npm run check:bundle` |

## Documentation
- [Implementation plan](docs/implementation-plan.md)
- [Architecture](docs/architecture.md)
- [API contracts](docs/api-contracts.md)
- [Architecture decisions](docs/decisions.md)
- [n8n workflows (Phase 3+)](docs/n8n-workflows.md)
