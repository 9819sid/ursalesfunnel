-- 0003_crm_core.sql
-- Phase 2 CRM core: versioned ICP configs, campaigns, companies, contacts,
-- sourced evidence, leads and activity timeline.
-- Every table carries tenant_id, composite FKs (tenant_id, id), RLS and audit triggers.
-- Forward-only. No destructive statements.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.campaign_status as enum ('draft', 'active', 'paused', 'completed', 'archived');
create type public.verification_status as enum ('unverified', 'verified', 'invalid', 'unknown');
create type public.evidence_entity_type as enum ('company', 'contact', 'lead');
create type public.lead_status as enum (
  'new',
  'researching',
  'review',
  'approved',
  'rejected',
  'enrolled',
  'disqualified'
);
create type public.activity_type as enum (
  'research',
  'score_change',
  'review',
  'approval',
  'rejection',
  'draft',
  'email_sent',
  'reply',
  'task',
  'call',
  'note',
  'import',
  'status_change'
);

-- ---------------------------------------------------------------------------
-- 1. Versioned ICP configurations (immutable rows; edits create version N + 1)
-- ---------------------------------------------------------------------------
create table public.icp_configs (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants (id) on delete cascade,
  config_key            text not null check (config_key ~ '^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$'),
  name                  text not null check (char_length(name) between 2 and 120),
  version               integer not null check (version >= 1),
  criteria_json         jsonb not null default '{}'::jsonb,
  exclusions_json       jsonb not null default '{}'::jsonb,
  weights_json          jsonb not null default '{}'::jsonb,
  custom_questions_json jsonb not null default '[]'::jsonb,
  notes                 text check (notes is null or char_length(notes) <= 1000),
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  unique (tenant_id, config_key, version),
  unique (tenant_id, id)
);
create index icp_configs_tenant_key_ver_idx on public.icp_configs (tenant_id, config_key, version desc);

create or replace function public.icp_configs_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'icp_configs rows are immutable; create a new version instead' using errcode = 'P0001';
end;
$$;

create trigger icp_configs_no_update
  before update on public.icp_configs
  for each row execute function public.icp_configs_immutable();

-- ---------------------------------------------------------------------------
-- 2. Campaigns (links a tenant's target ICP to leads & later sequences)
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 120),
  icp_config_id uuid,
  status        public.campaign_status not null default 'draft',
  owner_id      uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, icp_config_id)
    references public.icp_configs (tenant_id, id) on delete set null
);
create index campaigns_tenant_idx on public.campaigns (tenant_id, created_at desc);

create trigger campaigns_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Companies (deduplicated per tenant by normalized_domain)
-- ---------------------------------------------------------------------------
create table public.companies (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants (id) on delete cascade,
  normalized_domain text not null check (
    normalized_domain = lower(normalized_domain)
    and normalized_domain ~ '^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$'
  ),
  name              text not null check (char_length(name) between 1 and 200),
  website           text check (website is null or website ~* '^https?://'),
  location_json     jsonb not null default '{}'::jsonb,
  industry          text check (industry is null or char_length(industry) <= 120),
  size_band         text check (size_band is null or char_length(size_band) <= 60),
  employee_count    integer check (employee_count is null or employee_count >= 0),
  summary           text check (summary is null or char_length(summary) <= 4000),
  profile_json      jsonb not null default '{}'::jsonb,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (tenant_id, normalized_domain),
  unique (tenant_id, id)
);
create index companies_tenant_name_idx on public.companies (tenant_id, name);

create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Contacts (deduplicated per tenant by email_normalized when present)
-- ---------------------------------------------------------------------------
create table public.contacts (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id) on delete cascade,
  company_id          uuid not null,
  full_name           text not null check (char_length(full_name) between 1 and 160),
  title               text check (title is null or char_length(title) <= 160),
  email               text check (email is null or email like '%_@_%'),
  email_normalized    text generated always as (nullif(lower(trim(email)), '')) stored,
  phone               text check (phone is null or char_length(phone) <= 40),
  linkedin_url        text check (linkedin_url is null or linkedin_url ~* '^https?://'),
  verification_status public.verification_status not null default 'unverified',
  source              text check (source is null or char_length(source) <= 160),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, company_id)
    references public.companies (tenant_id, id) on delete cascade
);
create unique index contacts_tenant_email_uidx
  on public.contacts (tenant_id, email_normalized)
  where email_normalized is not null;
create index contacts_tenant_company_idx on public.contacts (tenant_id, company_id);

create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Evidence (every claim must record source_url, source_name, retrieved_at & confidence)
-- ---------------------------------------------------------------------------
create table public.evidence (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  entity_type  public.evidence_entity_type not null,
  entity_id    uuid not null,
  claim        text not null check (char_length(claim) between 2 and 1000),
  source_url   text not null check (source_url ~* '^https?://'),
  source_name  text not null check (char_length(source_name) between 1 and 160),
  observed_at  timestamptz,
  retrieved_at timestamptz not null default now(),
  confidence   numeric(3, 2) not null check (confidence >= 0 and confidence <= 1),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index evidence_tenant_entity_idx on public.evidence (tenant_id, entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- 6. Leads (one lead per company per campaign within a tenant)
-- ---------------------------------------------------------------------------
create table public.leads (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null references public.tenants (id) on delete cascade,
  company_id           uuid not null,
  primary_contact_id   uuid,
  campaign_id          uuid,
  score                integer check (score is null or (score >= 0 and score <= 100)),
  score_breakdown_json jsonb not null default '{}'::jsonb,
  status               public.lead_status not null default 'new',
  owner_id             uuid references public.profiles (id) on delete set null,
  reviewed_by          uuid references public.profiles (id) on delete set null,
  reviewed_at          timestamptz,
  review_reason        text check (review_reason is null or char_length(review_reason) <= 1000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, company_id)
    references public.companies (tenant_id, id) on delete cascade,
  foreign key (tenant_id, primary_contact_id)
    references public.contacts (tenant_id, id) on delete set null,
  foreign key (tenant_id, campaign_id)
    references public.campaigns (tenant_id, id) on delete set null
);
create unique index leads_tenant_campaign_company_uidx
  on public.leads (tenant_id, campaign_id, company_id)
  where campaign_id is not null;
create unique index leads_tenant_nocampaign_company_uidx
  on public.leads (tenant_id, company_id)
  where campaign_id is null;
create index leads_tenant_status_score_idx on public.leads (tenant_id, status, score desc nulls last);

create trigger leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Activities (append-only lead timeline)
-- ---------------------------------------------------------------------------
create table public.activities (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  lead_id       uuid not null,
  type          public.activity_type not null,
  actor_id      uuid references public.profiles (id) on delete set null,
  occurred_at   timestamptz not null default now(),
  summary       text not null check (char_length(summary) between 1 and 500),
  outcome       text check (outcome is null or char_length(outcome) <= 200),
  metadata_json jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  foreign key (tenant_id, lead_id)
    references public.leads (tenant_id, id) on delete cascade
);
create index activities_tenant_lead_occurred_idx on public.activities (tenant_id, lead_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Atomic ICP versioning RPC (computes version = max(version) + 1 safely)
-- ---------------------------------------------------------------------------
create or replace function public.create_icp_version(
  p_tenant_id uuid,
  p_config_key text,
  p_name text,
  p_criteria_json jsonb default '{}'::jsonb,
  p_exclusions_json jsonb default '{}'::jsonb,
  p_weights_json jsonb default '{}'::jsonb,
  p_custom_questions_json jsonb default '[]'::jsonb,
  p_notes text default null
)
returns public.icp_configs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next_version integer;
  v_row public.icp_configs%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if not public.has_tenant_role(
    p_tenant_id,
    array['owner', 'admin', 'manager']::public.tenant_role[]
  ) then
    raise exception 'Only workspace owners, admins and managers can edit ICP configs'
      using errcode = '42501';
  end if;

  -- Serialize version increments per (tenant_id, config_key) inside this transaction.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(p_tenant_id::text || ':' || lower(trim(p_config_key)))
  );

  select coalesce(max(version), 0) + 1
  into v_next_version
  from public.icp_configs
  where tenant_id = p_tenant_id
    and config_key = lower(trim(p_config_key));

  insert into public.icp_configs (
    tenant_id,
    config_key,
    name,
    version,
    criteria_json,
    exclusions_json,
    weights_json,
    custom_questions_json,
    notes,
    created_by
  )
  values (
    p_tenant_id,
    lower(trim(p_config_key)),
    trim(p_name),
    v_next_version,
    coalesce(p_criteria_json, '{}'::jsonb),
    coalesce(p_exclusions_json, '{}'::jsonb),
    coalesce(p_weights_json, '{}'::jsonb),
    coalesce(p_custom_questions_json, '[]'::jsonb),
    nullif(trim(p_notes), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.create_icp_version(uuid, text, text, jsonb, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.create_icp_version(uuid, text, text, jsonb, jsonb, jsonb, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.icp_configs enable row level security;
alter table public.campaigns enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.evidence enable row level security;
alter table public.leads enable row level security;
alter table public.activities enable row level security;

revoke all on
  public.icp_configs,
  public.campaigns,
  public.companies,
  public.contacts,
  public.evidence,
  public.leads,
  public.activities
from anon;

-- icp_configs: members read; manager+ insert; immutable (no update/delete)
create policy icp_configs_select on public.icp_configs
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy icp_configs_insert on public.icp_configs
  for insert to authenticated
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[])
    and (created_by is null or created_by = auth.uid())
  );

revoke update, delete on public.icp_configs from authenticated;

-- campaigns: members read; manager+ manage
create policy campaigns_select on public.campaigns
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy campaigns_insert on public.campaigns
  for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

create policy campaigns_update on public.campaigns
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

create policy campaigns_delete on public.campaigns
  for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

-- companies: members read; operator+ create/update; manager+ delete
create policy companies_select on public.companies
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy companies_insert on public.companies
  for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]));

create policy companies_update on public.companies
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]));

create policy companies_delete on public.companies
  for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

-- contacts: members read; operator+ create/update; manager+ delete
create policy contacts_select on public.contacts
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy contacts_insert on public.contacts
  for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]));

create policy contacts_update on public.contacts
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]))
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]));

create policy contacts_delete on public.contacts
  for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

-- evidence: members read; operator+ create; manager+ delete (no silent mutation of evidence)
create policy evidence_select on public.evidence
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy evidence_insert on public.evidence
  for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]));

create policy evidence_delete on public.evidence
  for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

revoke update on public.evidence from authenticated;

-- leads: members read; operator+ create/update, EXCEPT setting approved/rejected/enrolled
-- requires manager+ (enforces human review boundary at the DB layer too).
create policy leads_select on public.leads
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy leads_insert on public.leads
  for insert to authenticated
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[])
    and (
      status not in ('approved', 'rejected', 'enrolled')
      or public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[])
    )
  );

create policy leads_update on public.leads
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[]))
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[])
    and (
      status not in ('approved', 'rejected', 'enrolled')
      or public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[])
    )
  );

create policy leads_delete on public.leads
  for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager']::public.tenant_role[]));

-- activities: members read; operator+ append; immutable (no update/delete)
create policy activities_select on public.activities
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy activities_insert on public.activities
  for insert to authenticated
  with check (
    public.has_tenant_role(tenant_id, array['owner', 'admin', 'manager', 'operator']::public.tenant_role[])
    and (actor_id is null or actor_id = auth.uid())
  );

revoke update, delete on public.activities from authenticated;

-- ---------------------------------------------------------------------------
-- Audit triggers (reuses public.audit_row_change from 0002_audit.sql)
-- ---------------------------------------------------------------------------
create trigger icp_configs_audit
  after insert on public.icp_configs
  for each row execute function public.audit_row_change();
create trigger campaigns_audit
  after insert or update or delete on public.campaigns
  for each row execute function public.audit_row_change();
create trigger companies_audit
  after insert or update or delete on public.companies
  for each row execute function public.audit_row_change();
create trigger contacts_audit
  after insert or update or delete on public.contacts
  for each row execute function public.audit_row_change();
create trigger evidence_audit
  after insert or delete on public.evidence
  for each row execute function public.audit_row_change();
create trigger leads_audit
  after insert or update or delete on public.leads
  for each row execute function public.audit_row_change();
