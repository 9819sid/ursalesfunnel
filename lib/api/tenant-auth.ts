import "server-only";

import { apiError } from "@/lib/api/response";
import { can, isTenantRole, type Capability, type TenantRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { slugSchema } from "@/lib/validation/tenant";

export async function requireApiTenant(slug: string, capability: Capability) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: apiError(401, "UNAUTHORIZED", "Authentication required.") };
  }

  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return { error: apiError(404, "NOT_FOUND", "Workspace not found.") };
  }

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, slug, name, timezone")
    .eq("slug", parsedSlug.data)
    .neq("status", "archived")
    .maybeSingle();

  if (!tenant) {
    return { error: apiError(404, "NOT_FOUND", "Workspace not found.") };
  }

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

  const role: TenantRole = membership.role;
  if (!can(role, capability)) {
    return { error: apiError(403, "FORBIDDEN", "Insufficient role for this action.") };
  }

  return { supabase, user, tenant, role };
}
