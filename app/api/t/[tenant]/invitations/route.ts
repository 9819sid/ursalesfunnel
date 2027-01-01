import type { NextRequest } from "next/server";

import { apiError, apiOk } from "@/lib/api/response";
import { generateInvitationToken } from "@/lib/auth/invitation-token";
import { publicEnv } from "@/lib/env";
import { assignableRoles, can, isTenantRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { inviteMemberSchema } from "@/lib/validation/membership";
import { slugSchema } from "@/lib/validation/tenant";

type RouteContext = { params: Promise<{ tenant: string }> };

async function resolveApiTenant(slug: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: apiError(401, "UNAUTHORIZED", "Authentication required.") };

  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) return { error: apiError(404, "NOT_FOUND", "Workspace not found.") };

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, slug")
    .eq("slug", parsedSlug.data)
    .neq("status", "archived")
    .maybeSingle();
  if (!tenant) return { error: apiError(404, "NOT_FOUND", "Workspace not found.") };

  const { data: membership } = await supabase
    .from("tenant_memberships")
    .select("role, status")
    .eq("tenant_id", tenant.id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!membership || !isTenantRole(membership.role)) {
    return { error: apiError(404, "NOT_FOUND", "Workspace not found.") };
  }

  return { supabase, user, tenant, role: membership.role };
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { tenant: slug } = await context.params;
  const resolved = await resolveApiTenant(slug);
  if ("error" in resolved) return resolved.error;

  if (!can(resolved.role, "members.manage")) {
    return apiError(403, "FORBIDDEN", "Only owners and admins can view invitations.");
  }

  const { data, error } = await resolved.supabase
    .from("invitations")
    .select("id, email, role, expires_at, accepted_at, revoked_at, created_at")
    .eq("tenant_id", resolved.tenant.id)
    .order("created_at", { ascending: false });

  if (error) return apiError(500, "INTERNAL", "Could not load invitations.");
  return apiOk({ invitations: data ?? [] });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenant: slug } = await context.params;
  const resolved = await resolveApiTenant(slug);
  if ("error" in resolved) return resolved.error;

  if (!can(resolved.role, "members.manage")) {
    return apiError(403, "FORBIDDEN", "Only owners and admins can invite members.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "VALIDATION_FAILED", "Request body must be valid JSON.");
  }

  const parsed = inviteMemberSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_FAILED", "Invalid invitation payload.", {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  if (!assignableRoles(resolved.role).includes(parsed.data.role)) {
    return apiError(403, "FORBIDDEN", "Only workspace owners can grant the owner role.");
  }

  const { token, tokenHash } = generateInvitationToken();
  const { data, error } = await resolved.supabase
    .from("invitations")
    .insert({
      tenant_id: resolved.tenant.id,
      email: parsed.data.email,
      role: parsed.data.role,
      token_hash: tokenHash,
      invited_by: resolved.user.id,
    })
    .select("id, email, role, expires_at")
    .single();

  if (error || !data) {
    return apiError(500, "INTERNAL", "Could not create invitation.");
  }

  return apiOk(
    {
      invitation: data,
      invite_url: `${publicEnv().appUrl}/invite/${token}`,
    },
    201,
  );
}
