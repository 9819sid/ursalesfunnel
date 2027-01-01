-- 0001_core_tenancy.sql
-- Customer workspaces (tenants), staff profiles, memberships, invitations,
-- authorization helper functions and Row Level Security.
-- Forward-only. No destructive statements.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.platform_role as enum ('platform_admin', 'staff');
create type public.tenant_role as enum ('owner', 'admin', 'manager', 'operator', 'viewer');
create type public.membership_status as enum ('active', 'disabled');
create type public.tenant_status as enum ('active', 'paused', 'archived');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.tenants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$'),
  website     text check (website is null or website ~* '^https?://'),
  timezone    text not null default 'UTC',
  status      public.tenant_status not null default 'active',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null,
  full_name      text check (full_name is null or char_length(full_name) <= 120),
  platform_role  public.platform_role not null default 'staff',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.tenant_memberships (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.tenant_role not null,
  status      public.membership_status not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, user_id)
);
create index tenant_memberships_user_idx on public.tenant_memberships (user_id);

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  email        text not null check (email = lower(email) and email like '%_@_%'),
  role         public.tenant_role not null,
  token_hash   text not null unique,
  invited_by   uuid references public.profiles (id) on delete set null,
  expires_at   timestamptz not null default (now() + interval '7 days'),
  accepted_at  timestamptz,
  accepted_by  uuid references public.profiles (id) on delete set null,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index invitations_tenant_idx on public.invitations (tenant_id);

create trigger tenants_updated_at before update on public.tenants
  for each row execute function public.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger tenant_memberships_updated_at before update on public.tenant_memberships
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profile bootstrap: every auth user gets a profile (role 'staff').
-- platform_admin is granted manually / by the seed script only.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    nullif(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursive policy evaluation on tenant_memberships).
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and platform_role = 'platform_admin'
  );
$$;

create or replace function public.has_tenant_role(p_tenant_id uuid, p_roles public.tenant_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_memberships m
    join public.tenants t on t.id = m.tenant_id
    where m.tenant_id = p_tenant_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and t.status <> 'archived'
      and m.role = any (p_roles)
  );
$$;

create or replace function public.is_tenant_member(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_tenant_role(
    p_tenant_id,
    array['owner', 'admin', 'manager', 'operator', 'viewer']::public.tenant_role[]
  );
$$;

create or replace function public.shares_tenant_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_memberships mine
    join public.tenant_memberships theirs on theirs.tenant_id = mine.tenant_id
    where mine.user_id = auth.uid()
      and mine.status = 'active'
      and theirs.user_id = p_user_id
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.has_tenant_role(uuid, public.tenant_role[]) from public, anon;
revoke all on function public.is_tenant_member(uuid) from public, anon;
revoke all on function public.shares_tenant_with(uuid) from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.has_tenant_role(uuid, public.tenant_role[]) to authenticated;
grant execute on function public.is_tenant_member(uuid) to authenticated;
grant execute on function public.shares_tenant_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Guard: a tenant must always keep at least one active owner.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_tenant_has_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := coalesce(old.tenant_id, new.tenant_id);
begin
  -- Skip when the whole tenant is being removed (cascade).
  if not exists (select 1 from public.tenants where id = v_tenant) then
    return null;
  end if;
  if not exists (
    select 1 from public.tenant_memberships
    where tenant_id = v_tenant and role = 'owner' and status = 'active'
  ) then
    raise exception 'A workspace must keep at least one active owner'
      using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create constraint trigger tenant_memberships_keep_owner
  after update or delete on public.tenant_memberships
  deferrable initially deferred
  for each row execute function public.ensure_tenant_has_owner();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.invitations enable row level security;

-- Anonymous users get nothing.
revoke all on public.tenants, public.profiles, public.tenant_memberships, public.invitations from anon;

-- tenants: members read; owner/admin update; creation only via create_tenant().
create policy tenants_select on public.tenants
  for select to authenticated
  using (public.is_tenant_member(id));

create policy tenants_update on public.tenants
  for update to authenticated
  using (public.has_tenant_role(id, array['owner', 'admin']::public.tenant_role[]))
  with check (public.has_tenant_role(id, array['owner', 'admin']::public.tenant_role[]));

revoke insert, delete on public.tenants from authenticated;
revoke update on public.tenants from authenticated;
grant update (name, website, timezone) on public.tenants to authenticated;

-- profiles: see yourself and colleagues in shared workspaces; edit own name only.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.shares_tenant_with(id));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke insert, delete, update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- tenant_memberships: members read; owner/admin manage; only owners touch owner rows.
create policy memberships_select on public.tenant_memberships
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy memberships_insert on public.tenant_memberships
  for insert to authenticated
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[])
    and (role <> 'owner' or public.has_tenant_role(tenant_id, array['owner']::public.tenant_role[]))
  );

create policy memberships_update on public.tenant_memberships
  for update to authenticated
  using (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[])
    and (role <> 'owner' or public.has_tenant_role(tenant_id, array['owner']::public.tenant_role[]))
  )
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[])
    and (role <> 'owner' or public.has_tenant_role(tenant_id, array['owner']::public.tenant_role[]))
  );

create policy memberships_delete on public.tenant_memberships
  for delete to authenticated
  using (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[])
    and (role <> 'owner' or public.has_tenant_role(tenant_id, array['owner']::public.tenant_role[]))
  );

revoke update on public.tenant_memberships from authenticated;
grant update (role, status) on public.tenant_memberships to authenticated;

-- invitations: owner/admin only. Acceptance happens via accept_invitation().
create policy invitations_select on public.invitations
  for select to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[]));

create policy invitations_insert on public.invitations
  for insert to authenticated
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[])
    and invited_by = auth.uid()
    and accepted_at is null
    and revoked_at is null
    and (role <> 'owner' or public.has_tenant_role(tenant_id, array['owner']::public.tenant_role[]))
  );

create policy invitations_update on public.invitations
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin']::public.tenant_role[]));

revoke delete, update on public.invitations from authenticated;
grant update (revoked_at) on public.invitations to authenticated;
