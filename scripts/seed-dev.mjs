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

  console.log("Seed complete: 2 demo tenants and 8 staff accounts ready.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
