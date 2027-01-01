"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { type ActionState, dbErrorMessage, validationError } from "@/lib/actions";
import { ForbiddenError, requireTenantCapability } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";
import { icpConfigInputSchema, parseTagList } from "@/lib/validation/icp";
import { slugify } from "@/lib/validation/tenant";

function parseIntOr(raw: FormDataEntryValue | null, fallback: number): number {
  if (raw === null || raw === "") return fallback;
  const n = Number.parseInt(String(raw), 10);
  return Number.isNaN(n) ? fallback : n;
}

export async function saveIcpVersionAction(
  slug: string,
  redirectToKey: boolean,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "icp.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Only owners, admins and managers can edit ICP configurations." };
    }
    throw err;
  }

  const name = String(formData.get("name") ?? "");
  const rawKey = String(formData.get("configKey") ?? "").trim() || slugify(name);
  const rawRadius = String(formData.get("radiusMiles") ?? "").trim();

  const parsed = icpConfigInputSchema.safeParse({
    configKey: rawKey,
    name,
    criteria: {
      requiredIndustries: parseTagList(String(formData.get("requiredIndustries") ?? "")),
      preferredIndustries: parseTagList(String(formData.get("preferredIndustries") ?? "")),
      geographies: parseTagList(String(formData.get("geographies") ?? "")),
      radiusMiles: rawRadius === "" ? null : Number.parseInt(rawRadius, 10),
      sizeBands: parseTagList(String(formData.get("sizeBands") ?? "")),
      targetRoles: parseTagList(String(formData.get("targetRoles") ?? "")),
      buyingSignals: parseTagList(String(formData.get("buyingSignals") ?? "")),
    },
    exclusions: {
      industries: parseTagList(String(formData.get("excludedIndustries") ?? "")),
      domains: parseTagList(String(formData.get("excludedDomains") ?? "")),
      geographies: parseTagList(String(formData.get("excludedGeographies") ?? "")),
      keywords: parseTagList(String(formData.get("excludedKeywords") ?? "")),
    },
    weights: {
      industry: parseIntOr(formData.get("weightIndustry"), 25),
      geography: parseIntOr(formData.get("weightGeography"), 15),
      size: parseIntOr(formData.get("weightSize"), 20),
      roles: parseIntOr(formData.get("weightRoles"), 20),
      signals: parseIntOr(formData.get("weightSignals"), 20),
      reviewThreshold: parseIntOr(formData.get("reviewThreshold"), 60),
    },
    customQuestions: parseTagList(String(formData.get("customQuestions") ?? "")),
    notes: String(formData.get("notes") ?? ""),
  });

  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_icp_version", {
    p_tenant_id: ctx.tenant.id,
    p_config_key: parsed.data.configKey,
    p_name: parsed.data.name,
    p_criteria_json: parsed.data.criteria,
    p_exclusions_json: parsed.data.exclusions,
    p_weights_json: parsed.data.weights,
    p_custom_questions_json: parsed.data.customQuestions,
    p_notes: parsed.data.notes,
  });

  if (error || !data) {
    return { ok: false, message: dbErrorMessage(error) };
  }

  revalidatePath(`/t/${slug}/research-configs`);
  revalidatePath(`/t/${slug}/research-configs/${parsed.data.configKey}`);

  if (redirectToKey) {
    redirect(`/t/${slug}/research-configs/${parsed.data.configKey}`);
  }

  return {
    ok: true,
    message: `Saved ${data.name} as version v${data.version}. Previous versions remain immutable.`,
  };
}
