-- LeadOps Intelligence — seed notes
--
-- Auth users (auth.users) must be provisioned through the Supabase Auth Admin API
-- so password hashes, identities and the on_auth_user_created profile trigger
-- match hosted Supabase Cloud.
--
-- Run `npm run db:seed` (scripts/seed-dev.mjs) after pushing migrations to create
-- the two demo workspaces (Acme Dental Supply, Northwind Logistics) and their
-- isolated staff accounts idempotently.

select 1;
