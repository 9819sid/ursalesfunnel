import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { requireUser } from "@/lib/auth/session";
import { can, isTenantRole, type Capability, type TenantRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { slugSchema } from "@/lib/validation/tenant";
import type { Database } from "@/types/database";

export type Tenant = Database["public"]["Tables"]["tenants"]["Row"];

export type TenantContext = {
  tenant: Tenant;
  role: TenantRole;
  userId: string;
};

export class ForbiddenError extends Error {
  override name = "ForbiddenError";
  constructor(public readonly capability: Capability) {
    super(`Missing capability: ${capability}`);
  }
}

/**
 * Resolves the tenant for the current request and verifies active membership.
 * Non-members get a 404 (no tenant enumeration). RLS independently guarantees
 * the tenant row is invisible to non-members.
 */
export const getTenantContext = cache(async (slug: string): Promise<TenantContext> => {
  const user = await requireUser();
  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) notFound();

  const supabase = await createClient();
  const { data: tenant } = await supabase
    .from("tenants")
    .select("*")
    .eq("slug", parsedSlug.data)
    .neq("status", "archived")
    .maybeSingle();
  if (!tenant) notFound();

  const { data: membership } = await supabase
    .from("tenant_memberships")
    .select("role, status")
    .eq("tenant_id", tenant.id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!membership || !isTenantRole(membership.role)) notFound();

  return { tenant, role: membership.role, userId: user.id };
});

/** For server actions / route handlers: throws ForbiddenError when not allowed. */
export async function requireTenantCapability(slug: string, capability: Capability): Promise<TenantContext> {
  const ctx = await getTenantContext(slug);
  if (!can(ctx.role, capability)) throw new ForbiddenError(capability);
  return ctx;
}
