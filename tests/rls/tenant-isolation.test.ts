import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

import { generateInvitationToken } from "@/lib/auth/invitation-token";
import type { Database } from "@/types/database";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD;

const HAS_LIVE_ENV = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_KEY && SEED_PASSWORD);

function anonClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL!, ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function adminClient(): SupabaseClient<Database> {
  return createClient<Database>(SUPABASE_URL!, SERVICE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signedInClient(email: string): Promise<SupabaseClient<Database>> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({
    email,
    password: SEED_PASSWORD!,
  });
  if (error) throw new Error(`Failed to sign in ${email}: ${error.message}`);
  return client;
}

describe.skipIf(!HAS_LIVE_ENV)("Phase 1 RLS & multi-tenant isolation", () => {
  let admin: SupabaseClient<Database>;
  let acmeOwner: SupabaseClient<Database>;
  let acmeAdmin: SupabaseClient<Database>;
  let acmeViewer: SupabaseClient<Database>;
  let northwindOwner: SupabaseClient<Database>;
  let unassigned: SupabaseClient<Database>;
  let acmeTenantId: string;
  let northwindTenantId: string;

  beforeAll(async () => {
    admin = adminClient();
    const { data: tenants, error } = await admin
      .from("tenants")
      .select("id, slug")
      .in("slug", ["acme-dental", "northwind-logistics"]);
    if (error) throw error;

    acmeTenantId = tenants?.find((t) => t.slug === "acme-dental")?.id ?? "";
    northwindTenantId = tenants?.find((t) => t.slug === "northwind-logistics")?.id ?? "";
    if (!acmeTenantId || !northwindTenantId) {
      throw new Error("Seed tenants not found. Run `npm run db:push` and `npm run db:seed` first.");
    }

    [acmeOwner, acmeAdmin, acmeViewer, northwindOwner, unassigned] = await Promise.all([
      signedInClient("acme.owner@leadops.local"),
      signedInClient("acme.admin@leadops.local"),
      signedInClient("acme.viewer@leadops.local"),
      signedInClient("northwind.owner@leadops.local"),
      signedInClient("unassigned@leadops.local"),
    ]);
  });

  it("blocks anonymous reads on every Phase 1 table", async () => {
    const anon = anonClient();
    for (const table of [
      "tenants",
      "profiles",
      "tenant_memberships",
      "invitations",
      "audit_logs",
    ] as const) {
      const { data, error } = await anon.from(table).select("id").limit(1);
      expect(error !== null || (data ?? []).length === 0).toBe(true);
    }
  });

  it("isolates tenants: Acme owner cannot read or modify Northwind data", async () => {
    const { data: visibleTenants } = await acmeOwner.from("tenants").select("id, slug");
    expect(visibleTenants?.map((t) => t.slug)).toEqual(["acme-dental"]);

    const { data: nwTenant } = await acmeOwner
      .from("tenants")
      .select("id")
      .eq("id", northwindTenantId);
    expect(nwTenant).toEqual([]);

    const { data: nwMembers } = await acmeOwner
      .from("tenant_memberships")
      .select("id")
      .eq("tenant_id", northwindTenantId);
    expect(nwMembers).toEqual([]);

    const { data: nwAudit } = await acmeOwner
      .from("audit_logs")
      .select("id")
      .eq("tenant_id", northwindTenantId);
    expect(nwAudit).toEqual([]);

    const { error: crossInviteError } = await acmeOwner.from("invitations").insert({
      tenant_id: northwindTenantId,
      email: "intruder@leadops.local",
      role: "viewer",
      token_hash: generateInvitationToken().tokenHash,
      invited_by: (await acmeOwner.auth.getUser()).data.user!.id,
    });
    expect(crossInviteError).not.toBeNull();

    // Update against Northwind returns 0 updated rows.
    const { data: crossUpdate } = await acmeOwner
      .from("tenants")
      .update({ name: "Hijacked" })
      .eq("id", northwindTenantId)
      .select("id");
    expect(crossUpdate ?? []).toEqual([]);
  });

  it("enforces role boundaries inside a tenant", async () => {
    // Viewer cannot update workspace name
    const { data: viewerUpdate } = await acmeViewer
      .from("tenants")
      .update({ name: "Viewer Rename" })
      .eq("id", acmeTenantId)
      .select("id");
    expect(viewerUpdate ?? []).toEqual([]);

    // Viewer cannot read audit logs
    const { data: viewerAudit } = await acmeViewer
      .from("audit_logs")
      .select("id")
      .eq("tenant_id", acmeTenantId);
    expect(viewerAudit).toEqual([]);

    // Admin cannot invite someone as owner
    const { error: adminOwnerInviteErr } = await acmeAdmin.from("invitations").insert({
      tenant_id: acmeTenantId,
      email: "escalate@leadops.local",
      role: "owner",
      token_hash: generateInvitationToken().tokenHash,
      invited_by: (await acmeAdmin.auth.getUser()).data.user!.id,
    });
    expect(adminOwnerInviteErr).not.toBeNull();

    // Non-platform-admin cannot call create_tenant()
    const { error: nonAdminCreateErr } = await acmeOwner.rpc("create_tenant", {
      p_name: "Unauthorized Workspace",
      p_slug: "unauth-ws",
    });
    expect(nonAdminCreateErr).not.toBeNull();
  });

  it("keeps audit_logs append-only for authenticated users", async () => {
    const { data: logs } = await acmeOwner
      .from("audit_logs")
      .select("id")
      .eq("tenant_id", acmeTenantId)
      .limit(1);

    const targetId = logs?.[0]?.id;
    if (targetId) {
      const { error: delError } = await acmeOwner.from("audit_logs").delete().eq("id", targetId);
      expect(delError).not.toBeNull();
    }
  });

  it("accepts a valid invitation once and rejects wrong user or replay", async () => {
    const { token, tokenHash } = generateInvitationToken();
    const acmeOwnerUser = (await acmeOwner.auth.getUser()).data.user!;

    const { data: inv, error: insertErr } = await acmeOwner
      .from("invitations")
      .insert({
        tenant_id: acmeTenantId,
        email: "unassigned@leadops.local",
        role: "viewer",
        token_hash: tokenHash,
        invited_by: acmeOwnerUser.id,
      })
      .select("id")
      .single();
    expect(insertErr).toBeNull();

    try {
      // Wrong user cannot accept
      const { error: wrongUserErr } = await northwindOwner.rpc("accept_invitation", {
        p_token: token,
      });
      expect(wrongUserErr).not.toBeNull();

      // Intended user succeeds once
      const { data: joinedTenant, error: acceptErr } = await unassigned.rpc("accept_invitation", {
        p_token: token,
      });
      expect(acceptErr).toBeNull();
      expect(joinedTenant).toBe(acmeTenantId);

      // Replay fails
      const { error: replayErr } = await unassigned.rpc("accept_invitation", {
        p_token: token,
      });
      expect(replayErr).not.toBeNull();

      // Disabling membership immediately revokes read access
      const unassignedId = (await unassigned.auth.getUser()).data.user!.id;
      await admin
        .from("tenant_memberships")
        .update({ status: "disabled" })
        .eq("tenant_id", acmeTenantId)
        .eq("user_id", unassignedId);

      const { data: afterDisable } = await unassigned.from("tenants").select("id");
      expect(afterDisable).toEqual([]);
    } finally {
      // Clean up test membership and invitation
      const unassignedId = (await unassigned.auth.getUser()).data.user!.id;
      await admin
        .from("tenant_memberships")
        .delete()
        .eq("tenant_id", acmeTenantId)
        .eq("user_id", unassignedId);
      if (inv?.id) {
        await admin.from("invitations").delete().eq("id", inv.id);
      }
    }
  });

  it("isolates Phase 2 CRM core tables across tenants and enforces review/ICP rules", async () => {
    const acmeOperator = await signedInClient("acme.operator@leadops.local");

    // Cross-tenant read isolation on all Phase 2 tables
    for (const table of [
      "icp_configs",
      "campaigns",
      "companies",
      "contacts",
      "evidence",
      "leads",
      "activities",
    ] as const) {
      const { data } = await acmeOwner.from(table).select("id").eq("tenant_id", northwindTenantId);
      expect(data ?? []).toEqual([]);
    }

    // Cross-tenant insert blocked by RLS
    const { error: crossCompanyErr } = await acmeOwner.from("companies").insert({
      tenant_id: northwindTenantId,
      normalized_domain: "cross-tenant-test.example.com",
      name: "Cross Tenant Co",
    });
    expect(crossCompanyErr).not.toBeNull();

    // Operator cannot publish ICP versions (manager+ only)
    const { error: opIcpErr } = await acmeOperator.rpc("create_icp_version", {
      p_tenant_id: acmeTenantId,
      p_config_key: "op-blocked-icp",
      p_name: "Blocked ICP",
    });
    expect(opIcpErr).not.toBeNull();

    // Owner can publish ICP versions sequentially (v1 -> v2) and rows remain immutable
    const testKey = `rls-test-${Date.now()}`;
    const { data: v1, error: v1Err } = await acmeOwner.rpc("create_icp_version", {
      p_tenant_id: acmeTenantId,
      p_config_key: testKey,
      p_name: "RLS Test ICP",
    });
    expect(v1Err).toBeNull();
    expect(v1?.version).toBe(1);

    const { data: v2, error: v2Err } = await acmeOwner.rpc("create_icp_version", {
      p_tenant_id: acmeTenantId,
      p_config_key: testKey,
      p_name: "RLS Test ICP Updated",
    });
    expect(v2Err).toBeNull();
    expect(v2?.version).toBe(2);

    // Operator cannot approve a lead (manager+ only)
    const { data: acmeLead } = await acmeOperator
      .from("leads")
      .select("id")
      .eq("tenant_id", acmeTenantId)
      .limit(1)
      .maybeSingle();

    if (acmeLead?.id) {
      const { error: opApproveErr } = await acmeOperator
        .from("leads")
        .update({ status: "approved" })
        .eq("id", acmeLead.id);
      expect(opApproveErr).not.toBeNull();
    }

    // Cleanup test ICP rows
    await admin.from("icp_configs").delete().eq("tenant_id", acmeTenantId).eq("config_key", testKey);
  });
});
