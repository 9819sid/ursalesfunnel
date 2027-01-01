import type { NextRequest } from "next/server";

import { apiError, apiOk } from "@/lib/api/response";
import { createClient } from "@/lib/supabase/server";
import { createTenantSchema, slugify } from "@/lib/validation/tenant";

/**
 * POST /api/tenants — create a customer workspace (platform_admin only).
 * Caller becomes the initial owner inside the create_tenant() RPC.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("platform_role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.platform_role !== "platform_admin") {
    return apiError(403, "FORBIDDEN", "Only platform administrators can create customer workspaces.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "VALIDATION_FAILED", "Request body must be valid JSON.");
  }

  const raw = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const name = typeof raw.name === "string" ? raw.name : "";
  const slug = typeof raw.slug === "string" && raw.slug.trim() ? raw.slug : slugify(name);

  const parsed = createTenantSchema.safeParse({
    name,
    slug,
    timezone: typeof raw.timezone === "string" ? raw.timezone : "UTC",
    website: typeof raw.website === "string" ? raw.website : "",
  });

  if (!parsed.success) {
    return apiError(400, "VALIDATION_FAILED", "Invalid workspace details.", {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  const { data: tenantId, error } = await supabase.rpc("create_tenant", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_timezone: parsed.data.timezone,
    p_website: parsed.data.website,
  });

  if (error || !tenantId) {
    if (error?.code === "23505") {
      return apiError(409, "CONFLICT", "A workspace with that slug already exists.");
    }
    if (error?.code === "22023") {
      return apiError(400, "VALIDATION_FAILED", error.message);
    }
    return apiError(500, "INTERNAL", "Could not create workspace.");
  }

  return apiOk(
    {
      id: tenantId,
      name: parsed.data.name,
      slug: parsed.data.slug,
      timezone: parsed.data.timezone,
      website: parsed.data.website,
    },
    201,
  );
}
