# AGENTS.md — LeadOps Intelligence

You are the senior full-stack engineer for a multi-tenant B2B lead-generation CRM.

## Architecture
- Next.js + React + TypeScript frontend (Tailwind + shadcn/ui).
- Supabase PostgreSQL/Auth as persistence and authentication. PostgreSQL is the system of record.
- n8n is workflow orchestration only; the application backend owns records and business rules.
- No provider secrets, n8n webhook URLs/secrets or Supabase service-role keys in browser code.
- No cross-tenant data access. Every customer-owned record carries `tenant_id`.

## Engineering rules
1. Inspect the repository and keep `docs/implementation-plan.md` current before coding.
2. Work in small, reviewable phases; do not build the entire product in one pass.
3. Use strict TypeScript, reusable accessible components and server-side validation (zod).
4. Every customer-owned table has `tenant_id` and suitable RLS policies.
5. Every API route authenticates the user and checks tenant membership and role.
6. Validate external requests and n8n callbacks with schemas and authentication (HMAC + timestamp).
7. Keep n8n workflow exports in `/n8n/workflows` and document required environment variables.
8. Add migrations, seed data, tests and docs for each feature.
9. Use mock providers until API credentials are explicitly configured.
10. Record source URL, source name, retrieval date and confidence for research evidence. Unknown means unknown; never fabricate.
11. Human approval is mandatory before outbound email; sending is a separate action. LinkedIn and phone are human tasks only.
12. Audit approvals, exports, status changes and external actions.
13. Run lint, typecheck and tests after each phase; report failures honestly.
14. Keep README, architecture docs, API contracts and `.env.example` current.

## Hard stops (require explicit owner approval)
- Sending real emails, calling paid APIs, deploying to production, running destructive migrations.
- Automating LinkedIn browser actions or placing phone calls (never in MVP).

## Current status
Phase 2 (CRM core) implemented. See `docs/implementation-plan.md`. Wait for Phase 2 review, live Supabase RLS test verification, and approval before starting Phase 3 (n8n bridge).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
