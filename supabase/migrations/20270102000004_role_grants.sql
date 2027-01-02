-- 0004_role_grants.sql
-- Explicit schema and table grants for authenticated and service_role.
-- Needed when migrations are applied via Supabase SQL Editor (where default
-- privileges may not grant access on newly created public tables).
-- Every authenticated grant remains strictly constrained by RLS policies and
-- column-level update restrictions from migrations 0001–0003.

grant usage on schema public to authenticated, service_role;

-- service_role (server-only scripts & future signed n8n callbacks)
grant all on
  public.tenants,
  public.profiles,
  public.tenant_memberships,
  public.invitations,
  public.audit_logs,
  public.icp_configs,
  public.campaigns,
  public.companies,
  public.contacts,
  public.evidence,
  public.leads,
  public.activities
to service_role;

-- authenticated (least-privilege grants matching RLS & immutability rules)
grant select, update (name, website, timezone) on public.tenants to authenticated;
grant select, update (full_name) on public.profiles to authenticated;
grant select, insert, delete, update (role, status) on public.tenant_memberships to authenticated;
grant select, insert, update (revoked_at) on public.invitations to authenticated;
grant select on public.audit_logs to authenticated;

grant select, insert on public.icp_configs to authenticated;
grant select, insert, update, delete on public.campaigns to authenticated;
grant select, insert, update, delete on public.companies to authenticated;
grant select, insert, update, delete on public.contacts to authenticated;
grant select, insert, delete on public.evidence to authenticated;
grant select, insert, update, delete on public.leads to authenticated;
grant select, insert on public.activities to authenticated;

-- Ensure anon remains completely blocked on all tables
revoke all on
  public.tenants,
  public.profiles,
  public.tenant_memberships,
  public.invitations,
  public.audit_logs,
  public.icp_configs,
  public.campaigns,
  public.companies,
  public.contacts,
  public.evidence,
  public.leads,
  public.activities
from anon;
