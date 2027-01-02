import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const envLocal = resolve(process.cwd(), ".env.local");
if (existsSync(envLocal)) {
  loadEnv({ path: envLocal, override: true });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const seedPassword = process.env.SEED_USER_PASSWORD;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
if (!seedPassword || seedPassword.length < 12) {
  console.error("Missing SEED_USER_PASSWORD in .env.local (must be at least 12 characters).");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DEMO_USERS = [
  { email: "admin@leadops.local", fullName: "LeadOps Platform Admin", platformRole: "platform_admin" },
  { email: "acme.owner@leadops.local", fullName: "Alice Owner (Acme)", platformRole: "staff" },
  { email: "acme.admin@leadops.local", fullName: "Aaron Admin (Acme)", platformRole: "staff" },
  { email: "acme.operator@leadops.local", fullName: "Omar Operator (Acme)", platformRole: "staff" },
  { email: "acme.viewer@leadops.local", fullName: "Vera Viewer (Acme)", platformRole: "staff" },
  { email: "northwind.owner@leadops.local", fullName: "Nora Owner (Northwind)", platformRole: "staff" },
  { email: "northwind.viewer@leadops.local", fullName: "Neil Viewer (Northwind)", platformRole: "staff" },
  { email: "unassigned@leadops.local", fullName: "Uma Unassigned", platformRole: "staff" },
];

const DEMO_TENANTS = [
  {
    name: "Acme Dental Supply",
    slug: "acme-dental",
    timezone: "America/New_York",
    website: "https://acmedental.example.com",
  },
  {
    name: "Northwind Logistics",
    slug: "northwind-logistics",
    timezone: "Europe/London",
    website: "https://northwind.example.com",
  },
];

const DEMO_MEMBERSHIPS = [
  { tenantSlug: "acme-dental", email: "admin@leadops.local", role: "owner" },
  { tenantSlug: "acme-dental", email: "acme.owner@leadops.local", role: "owner" },
  { tenantSlug: "acme-dental", email: "acme.admin@leadops.local", role: "admin" },
  { tenantSlug: "acme-dental", email: "acme.operator@leadops.local", role: "operator" },
  { tenantSlug: "acme-dental", email: "acme.viewer@leadops.local", role: "viewer" },
  { tenantSlug: "northwind-logistics", email: "admin@leadops.local", role: "owner" },
  { tenantSlug: "northwind-logistics", email: "northwind.owner@leadops.local", role: "owner" },
  { tenantSlug: "northwind-logistics", email: "northwind.viewer@leadops.local", role: "viewer" },
];

async function listAllUsers() {
  const map = new Map();
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const user of data.users) {
      if (user.email) map.set(user.email.toLowerCase(), user);
    }
    if (data.users.length < 200) break;
    page += 1;
  }
  return map;
}

async function seedCrmSampleData(tenantIds, userIds) {
  const acmeId = tenantIds.get("acme-dental");
  const nwId = tenantIds.get("northwind-logistics");
  const acmeOwnerId = userIds.get("acme.owner@leadops.local");
  const nwOwnerId = userIds.get("northwind.owner@leadops.local");

  // 1. Seed ICP configs (v1 + v2 for Acme, v1 for Northwind)
  const icpRows = [
    {
      tenant_id: acmeId,
      config_key: "northeast-dental-groups",
      name: "Northeast Multi-Site Dental Groups",
      version: 1,
      criteria_json: {
        requiredIndustries: ["Dental Clinics"],
        preferredIndustries: ["Orthodontics", "DSOs"],
        geographies: ["New York", "New Jersey", "Massachusetts"],
        radiusMiles: 75,
        sizeBands: ["11-50", "51-200"],
        targetRoles: ["Practice Manager", "VP Operations", "Managing Partner"],
        buyingSignals: ["Opening new clinic", "Hiring dental hygienists"],
      },
      exclusions_json: {
        industries: ["Dental Insurance"],
        domains: [],
        geographies: [],
        keywords: ["student clinic"],
      },
      weights_json: { industry: 25, geography: 15, size: 20, roles: 20, signals: 20, reviewThreshold: 60 },
      custom_questions_json: ["How many clinic locations do they operate?"],
      notes: "Initial Q1 baseline",
      created_by: acmeOwnerId,
    },
    {
      tenant_id: nwId,
      config_key: "uk-cold-chain-fleets",
      name: "UK Cold-Chain Regional Fleets",
      version: 1,
      criteria_json: {
        requiredIndustries: ["Cold Chain Logistics", "Freight & Distribution"],
        preferredIndustries: ["Pharmaceutical Distribution"],
        geographies: ["United Kingdom"],
        radiusMiles: null,
        sizeBands: ["51-200", "201-500"],
        targetRoles: ["Head of Fleet", "Operations Director"],
        buyingSignals: ["Fleet expansion", "ISO 9001 renewal"],
      },
      exclusions_json: { industries: ["Airlines"], domains: [], geographies: [], keywords: [] },
      weights_json: { industry: 30, geography: 15, size: 20, roles: 20, signals: 15, reviewThreshold: 65 },
      custom_questions_json: ["Do they run temperature-controlled vehicles?"],
      notes: "Initial UK target segment",
      created_by: nwOwnerId,
    },
  ];

  const icpIds = new Map();
  for (const row of icpRows) {
    const { data: existing } = await admin
      .from("icp_configs")
      .select("id")
      .eq("tenant_id", row.tenant_id)
      .eq("config_key", row.config_key)
      .eq("version", row.version)
      .maybeSingle();

    if (existing) {
      icpIds.set(`${row.tenant_id}:${row.config_key}`, existing.id);
    } else {
      const { data, error } = await admin.from("icp_configs").insert(row).select("id").single();
      if (error) throw error;
      icpIds.set(`${row.tenant_id}:${row.config_key}`, data.id);
    }
  }

  // 2. Seed campaigns
  const campaignSpecs = [
    {
      tenant_id: acmeId,
      name: "Q1 Northeast Dental Supply",
      icp_config_id: icpIds.get(`${acmeId}:northeast-dental-groups`),
      status: "active",
      owner_id: acmeOwnerId,
    },
    {
      tenant_id: nwId,
      name: "UK Cold-Chain Outreach",
      icp_config_id: icpIds.get(`${nwId}:uk-cold-chain-fleets`),
      status: "active",
      owner_id: nwOwnerId,
    },
  ];

  const campaignIds = new Map();
  for (const spec of campaignSpecs) {
    const { data: existing } = await admin
      .from("campaigns")
      .select("id")
      .eq("tenant_id", spec.tenant_id)
      .eq("name", spec.name)
      .maybeSingle();

    if (existing) {
      campaignIds.set(spec.tenant_id, existing.id);
    } else {
      const { data, error } = await admin.from("campaigns").insert(spec).select("id").single();
      if (error) throw error;
      campaignIds.set(spec.tenant_id, data.id);
    }
  }

  // 3. Seed companies, contacts, evidence, leads & activities for each tenant
  const sampleRecords = [
    {
      tenantId: acmeId,
      ownerId: acmeOwnerId,
      company: {
        normalized_domain: "brightsmile-dental.example.com",
        name: "BrightSmile Dental Group",
        website: "https://brightsmile-dental.example.com",
        industry: "Dental Clinics",
        employee_count: 42,
        size_band: "11-50",
        location_json: { city: "New York", region: "NY", country: "USA" },
        summary: "Multi-site restorative and cosmetic dental group operating across NYC.",
      },
      contact: {
        full_name: "Dr. Priya Patel",
        title: "Practice Manager",
        email: "priya@brightsmile-dental.example.com",
        phone: "+1-212-555-0140",
        linkedin_url: "https://www.linkedin.com/in/priya-patel-example",
        verification_status: "verified",
        source: "seed_demo",
      },
      evidence: {
        claim: "Operates 4 clinic locations in Manhattan and Brooklyn.",
        source_url: "https://brightsmile-dental.example.com/locations",
        source_name: "BrightSmile Locations Page",
        confidence: 0.92,
      },
      lead: {
        score: 84,
        status: "review",
        score_breakdown_json: { industry: 25, geography: 15, size: 18, roles: 16, signals: 10 },
      },
    },
    {
      tenantId: nwId,
      ownerId: nwOwnerId,
      company: {
        normalized_domain: "frostline-freight.example.co.uk",
        name: "Frostline Freight Ltd",
        website: "https://frostline-freight.example.co.uk",
        industry: "Cold Chain Logistics",
        employee_count: 135,
        size_band: "51-200",
        location_json: { city: "Birmingham", region: "West Midlands", country: "United Kingdom" },
        summary: "Temperature-controlled pharmaceutical and food distribution fleet across the UK.",
      },
      contact: {
        full_name: "Graham Mercer",
        title: "Head of Fleet",
        email: "g.mercer@frostline-freight.example.co.uk",
        phone: "+44-121-496-0112",
        linkedin_url: "https://www.linkedin.com/in/graham-mercer-example",
        verification_status: "verified",
        source: "seed_demo",
      },
      evidence: {
        claim: "Added 14 electric refrigerated vans to Midlands depot in late 2026.",
        source_url: "https://frostline-freight.example.co.uk/news/fleet-expansion",
        source_name: "Frostline Press Release",
        confidence: 0.88,
      },
      lead: {
        score: 81,
        status: "review",
        score_breakdown_json: { industry: 28, geography: 15, size: 18, roles: 12, signals: 8 },
      },
    },
  ];

  for (const item of sampleRecords) {
    const { data: company, error: coErr } = await admin
      .from("companies")
      .upsert(
        { tenant_id: item.tenantId, created_by: item.ownerId, ...item.company },
        { onConflict: "tenant_id,normalized_domain" },
      )
      .select("id")
      .single();
    if (coErr) throw coErr;

    const { data: existingContact } = await admin
      .from("contacts")
      .select("id")
      .eq("tenant_id", item.tenantId)
      .eq("email_normalized", item.contact.email.toLowerCase())
      .maybeSingle();

    let contactId = existingContact?.id;
    if (!contactId) {
      const { data: insertedCt, error: ctErr } = await admin
        .from("contacts")
        .insert({ tenant_id: item.tenantId, company_id: company.id, ...item.contact })
        .select("id")
        .single();
      if (ctErr) throw ctErr;
      contactId = insertedCt.id;
    }

    const { count: evCount } = await admin
      .from("evidence")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", item.tenantId)
      .eq("entity_type", "company")
      .eq("entity_id", company.id);

    if ((evCount ?? 0) === 0) {
      const { error: evErr } = await admin.from("evidence").insert({
        tenant_id: item.tenantId,
        entity_type: "company",
        entity_id: company.id,
        created_by: item.ownerId,
        ...item.evidence,
      });
      if (evErr) throw evErr;
    }

    const campaignId = campaignIds.get(item.tenantId);
    const { data: existingLead } = await admin
      .from("leads")
      .select("id")
      .eq("tenant_id", item.tenantId)
      .eq("campaign_id", campaignId)
      .eq("company_id", company.id)
      .maybeSingle();

    if (!existingLead) {
      const { data: insertedLead, error: leadErr } = await admin
        .from("leads")
        .insert({
          tenant_id: item.tenantId,
          company_id: company.id,
          primary_contact_id: contactId,
          campaign_id: campaignId,
          owner_id: item.ownerId,
          ...item.lead,
        })
        .select("id")
        .single();
      if (leadErr) throw leadErr;

      await admin.from("activities").insert({
        tenant_id: item.tenantId,
        lead_id: insertedLead.id,
        type: "research",
        actor_id: item.ownerId,
        summary: `Demo lead seeded for ${item.company.name} with initial fit score ${item.lead.score}/100.`,
      });
    }
  }
}

async function main() {
  const existingUsers = await listAllUsers();
  const userIds = new Map();

  for (const spec of DEMO_USERS) {
    let user = existingUsers.get(spec.email);
    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email: spec.email,
        password: seedPassword,
        email_confirm: true,
        user_metadata: { full_name: spec.fullName },
      });
      if (error || !data.user) {
        throw new Error(`Failed to create user ${spec.email}: ${error?.message ?? "unknown"}`);
      }
      user = data.user;
      console.log(`Created user: ${spec.email}`);
    } else {
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        password: seedPassword,
        email_confirm: true,
        user_metadata: { full_name: spec.fullName },
      });
      if (error) throw error;
      console.log(`Updated user: ${spec.email}`);
    }

    userIds.set(spec.email, user.id);

    const { error: profileError } = await admin.from("profiles").upsert(
      {
        id: user.id,
        email: spec.email,
        full_name: spec.fullName,
        platform_role: spec.platformRole,
      },
      { onConflict: "id" },
    );
    if (profileError) throw profileError;
  }

  const adminId = userIds.get("admin@leadops.local");
  const tenantIds = new Map();

  for (const spec of DEMO_TENANTS) {
    const { data: existing } = await admin
      .from("tenants")
      .select("id")
      .eq("slug", spec.slug)
      .maybeSingle();

    if (existing) {
      tenantIds.set(spec.slug, existing.id);
      console.log(`Found tenant: ${spec.slug}`);
    } else {
      const { data, error } = await admin
        .from("tenants")
        .insert({
          name: spec.name,
          slug: spec.slug,
          timezone: spec.timezone,
          website: spec.website,
          created_by: adminId,
        })
        .select("id")
        .single();
      if (error || !data) throw error ?? new Error(`Failed to create tenant ${spec.slug}`);
      tenantIds.set(spec.slug, data.id);
      console.log(`Created tenant: ${spec.slug}`);
    }
  }

  for (const m of DEMO_MEMBERSHIPS) {
    const tenantId = tenantIds.get(m.tenantSlug);
    const userId = userIds.get(m.email);
    const { error } = await admin.from("tenant_memberships").upsert(
      {
        tenant_id: tenantId,
        user_id: userId,
        role: m.role,
        status: "active",
      },
      { onConflict: "tenant_id,user_id" },
    );
    if (error) throw error;
  }

  await seedCrmSampleData(tenantIds, userIds);
  console.log("Seed complete: 2 demo tenants, 8 staff accounts and Phase 2 CRM records ready.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
