import type { NextRequest } from "next/server";
import { z } from "zod";

import { apiError, apiOk } from "@/lib/api/response";
import { requireApiTenant } from "@/lib/api/tenant-auth";
import { runCompaniesCsvImport } from "@/lib/crm/import-companies";

const importRequestSchema = z.object({
  csv: z.string().min(1, { message: "CSV content is required" }).max(2_000_000),
  mode: z.enum(["dry_run", "commit"]).default("dry_run"),
  createLeads: z.boolean().default(true),
  campaignId: z.uuid().nullable().optional().default(null),
});

type RouteContext = { params: Promise<{ tenant: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenant: slug } = await context.params;
  const auth = await requireApiTenant(slug, "records.edit");
  if ("error" in auth) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "VALIDATION_FAILED", "Request body must be valid JSON.");
  }

  const parsed = importRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_FAILED", "Invalid CSV import payload.", {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  if (parsed.data.campaignId) {
    const { data: camp } = await auth.supabase
      .from("campaigns")
      .select("id")
      .eq("tenant_id", auth.tenant.id)
      .eq("id", parsed.data.campaignId)
      .maybeSingle();
    if (!camp) {
      return apiError(400, "VALIDATION_FAILED", "Selected campaign does not belong to this workspace.");
    }
  }

  try {
    const result = await runCompaniesCsvImport({
      supabase: auth.supabase,
      tenantId: auth.tenant.id,
      actorId: auth.user.id,
      csvText: parsed.data.csv,
      mode: parsed.data.mode,
      createLeads: parsed.data.createLeads,
      campaignId: parsed.data.campaignId,
    });
    return apiOk(result, parsed.data.mode === "commit" ? 201 : 200);
  } catch {
    return apiError(500, "INTERNAL", "CSV import failed.");
  }
}
