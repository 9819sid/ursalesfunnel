-- 0002_audit.sql
-- Append-only audit log, audit triggers and privileged RPCs
-- (create_tenant, accept_invitation). Forward-only.

create table public.audit_logs (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants (id) on delete cascade,
  actor_id          uuid references public.profiles (id) on delete set null,
  action            text not null,
  entity_type       text not null,
  entity_id         uuid,
  before_after_json jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);
create index audit_logs_tenant_created_idx on public.audit_logs (tenant_id, created_at desc);

alter table public.audit_logs enable row level security;

-- Read: workspace owner/admin only. No insert/update/delete for any client role;
-- rows are written exclusively by SECURITY DEFINER functions below.
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[]));

revoke all on public.audit_logs from anon;
revoke insert, update, delete, truncate on public.audit_logs from authenticated;

-- Even privileged writers cannot rewrite history.
create or replace function public.audit_logs_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = 'P0001';
end;
$$;

create trigger audit_logs_no_update
  before update on public.audit_logs
  for each row execute function public.audit_logs_immutable();

-- ---------------------------------------------------------------------------
-- Writer
-- ---------------------------------------------------------------------------
create or replace function public.write_audit(
  p_tenant_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_before_after jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, before_after_json)
  values (p_tenant_id, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_before_after, '{}'::jsonb));
$$;

revoke all on function public.write_audit(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

-- Generic row-change trigger. Strips secrets (token_hash) from snapshots.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'token_hash' else null end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'token_hash' else null end;
  v_row jsonb := coalesce(v_new, v_old);
  v_tenant uuid;
begin
  v_tenant := case when tg_table_name = 'tenants' then (v_row ->> 'id')::uuid
                   else (v_row ->> 'tenant_id')::uuid end;

  -- Tenant row already gone (cascade delete): nothing to attach the log to.
  if not exists (select 1 from public.tenants where id = v_tenant) then
    return null;
  end if;

  if tg_op = 'UPDATE' and v_old - 'updated_at' = v_new - 'updated_at' then
    return null;
  end if;

  perform public.write_audit(
    v_tenant,
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    (v_row ->> 'id')::uuid,
    jsonb_build_object('before', v_old, 'after', v_new)
  );
  return null;
end;
$$;

create trigger tenants_audit
  after insert or update on public.tenants
  for each row execute function public.audit_row_change();
create trigger tenant_memberships_audit
  after insert or update or delete on public.tenant_memberships
  for each row execute function public.audit_row_change();
create trigger invitations_audit
  after insert or update on public.invitations
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- RPC: create a customer workspace (platform_admin only).
-- The caller becomes the first owner.
-- ---------------------------------------------------------------------------
create or replace function public.create_tenant(
  p_name text,
  p_slug text,
  p_timezone text default 'UTC',
  p_website text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if not public.is_platform_admin() then
    raise exception 'Only platform admins can create workspaces' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Unknown timezone %', p_timezone using errcode = '22023';
  end if;

  insert into public.tenants (name, slug, timezone, website, created_by)
  values (trim(p_name), lower(trim(p_slug)), p_timezone, nullif(trim(p_website), ''), auth.uid())
  returning id into v_tenant;

  insert into public.tenant_memberships (tenant_id, user_id, role)
  values (v_tenant, auth.uid(), 'owner');

  return v_tenant;
end;
$$;

revoke all on function public.create_tenant(text, text, text, text) from public, anon;
grant execute on function public.create_tenant(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: accept an invitation. Token is hashed with SHA-256 and must match an
-- unexpired, unrevoked, unaccepted invitation addressed to the caller's email.
-- ---------------------------------------------------------------------------
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations%rowtype;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select lower(email) into v_email from auth.users where id = auth.uid();

  select * into v_inv
  from public.invitations
  where token_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8')), 'hex')
  for update;

  if not found
     or v_inv.accepted_at is not null
     or v_inv.revoked_at is not null
     or v_inv.expires_at < now() then
    raise exception 'Invitation is invalid or has expired' using errcode = 'P0002';
  end if;

  if v_inv.email <> v_email then
    raise exception 'Invitation was issued to a different email address' using errcode = '42501';
  end if;

  insert into public.tenant_memberships (tenant_id, user_id, role, status)
  values (v_inv.tenant_id, auth.uid(), v_inv.role, 'active')
  on conflict (tenant_id, user_id)
  do update set role = excluded.role, status = 'active';

  update public.invitations
  set accepted_at = now(), accepted_by = auth.uid()
  where id = v_inv.id;

  return v_inv.tenant_id;
end;
$$;

revoke all on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;
