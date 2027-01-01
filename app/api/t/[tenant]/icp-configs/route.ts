import type { NextRequest } from "next/server";

import { apiError, apiOk } from "@/lib/api/response";
import { requireApiTenant } from "@/lib/api/tenant-auth";
import { icpConfigInputSchema } from "@/lib/validation/icp";

type RouteContext = { params: Promise<{ tenant: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { tenant: slug } = await context.params;
  const auth = await requireApiTenant(slug, "tenant.view");
  if ("error" in auth) return auth.error;

  const { data, error } = await auth.supabase
    .from("icp_configs")
    .select("*")
    .eq("tenant_id", auth.tenant.id)
    .order("config_key", { ascending: true })
    .order("version", { ascending: false });

  if (error) return apiError(500, "INTERNAL", "Could not load ICP configurations.");
  return apiOk({ icp_configs: data ?? [] });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenant: slug } = await context.params;
  const auth = await requireApiTenant(slug, "icp.edit");
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "VALIDATION_FAILED", "Request body must be valid JSON.");
  }

  const parsed = icpConfigInputSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_FAILED", "Invalid ICP configuration.", {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  const { data, error } = await auth.supabase.rpc("create_icp_version", {
    p_tenant_id: auth.tenant.id,
    p_config_key: parsed.data.configKey,
    p_name: parsed.data.name,
    p_criteria_json: parsed.data.criteria,
    p_exclusions_json: parsed.data.exclusions,
    p_weights_json: parsed.data.weights,
    p_custom_questions_json: parsed.data.customQuestions,
    p_notes: parsed.data.notes,
  });

  if (error || !data) {
    return apiError(500, "INTERNAL", "Could not publish ICP version.");
  }

  return apiOk({ icp_config: data }, 201);
}
