"use server";

import { revalidatePath } from "next/cache";

import { type ActionState, dbErrorMessage, validationError } from "@/lib/actions";
import { can } from "@/lib/permissions/roles";
import { ForbiddenError, requireTenantCapability } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";
import {
  addActivityNoteSchema,
  campaignInputSchema,
  createLeadSchema,
  updateLeadStatusSchema,
} from "@/lib/validation/crm";

export async function createCampaignAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "campaigns.manage");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Only owners, admins and managers can create campaigns." };
    }
    throw err;
  }

  const parsed = campaignInputSchema.safeParse({
    name: formData.get("name"),
    icpConfigId: formData.get("icpConfigId") ?? "",
    status: formData.get("status") ?? "draft",
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").insert({
    tenant_id: ctx.tenant.id,
    name: parsed.data.name,
    icp_config_id: parsed.data.icpConfigId,
    status: parsed.data.status,
    owner_id: ctx.userId,
  });

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}/leads`);
  revalidatePath(`/t/${slug}/companies`);
  return { ok: true, message: `Campaign "${parsed.data.name}" created.` };
}

export async function createLeadAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "records.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Your role cannot create leads." };
    }
    throw err;
  }

  const parsed = createLeadSchema.safeParse({
    companyId: formData.get("companyId"),
    primaryContactId: formData.get("primaryContactId") ?? "",
    campaignId: formData.get("campaignId") ?? "",
    score: formData.get("score"),
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { data: lead, error } = await supabase
    .from("leads")
    .insert({
      tenant_id: ctx.tenant.id,
      company_id: parsed.data.companyId,
      primary_contact_id: parsed.data.primaryContactId,
      campaign_id: parsed.data.campaignId,
      score: parsed.data.score,
      status: "new",
      owner_id: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !lead) return { ok: false, message: dbErrorMessage(error) };

  await supabase.from("activities").insert({
    tenant_id: ctx.tenant.id,
    lead_id: lead.id,
    type: "status_change",
    actor_id: ctx.userId,
    summary: "Lead created in workspace.",
    metadata_json: { status: "new", score: parsed.data.score },
  });

  revalidatePath(`/t/${slug}/leads`);
  return { ok: true, message: "Lead created.", data: { leadId: lead.id } };
}

const REVIEW_STATUSES = new Set(["approved", "rejected", "enrolled"]);

export async function updateLeadStatusAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "records.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Your role cannot update leads." };
    }
    throw err;
  }

  const parsed = updateLeadStatusSchema.safeParse({
    leadId: formData.get("leadId"),
    status: formData.get("status"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);

  if (REVIEW_STATUSES.has(parsed.data.status) && !can(ctx.role, "leads.review")) {
    return {
      ok: false,
      message: "Only owners, admins and managers can approve, reject or enroll leads.",
    };
  }

  const isReviewDecision = parsed.data.status === "approved" || parsed.data.status === "rejected";
  const supabase = await createClient();

  const { error } = await supabase
    .from("leads")
    .update({
      status: parsed.data.status,
      ...(isReviewDecision
        ? {
            reviewed_by: ctx.userId,
            reviewed_at: new Date().toISOString(),
            review_reason: parsed.data.reason,
          }
        : {}),
    })
    .eq("id", parsed.data.leadId)
    .eq("tenant_id", ctx.tenant.id);

  if (error) return { ok: false, message: dbErrorMessage(error) };

  const activityType =
    parsed.data.status === "approved"
      ? "approval"
      : parsed.data.status === "rejected"
        ? "rejection"
        : "status_change";

  await supabase.from("activities").insert({
    tenant_id: ctx.tenant.id,
    lead_id: parsed.data.leadId,
    type: activityType,
    actor_id: ctx.userId,
    summary: `Lead status updated to ${parsed.data.status}.`,
    outcome: parsed.data.reason,
    metadata_json: { status: parsed.data.status },
  });

  revalidatePath(`/t/${slug}/leads`);
  revalidatePath(`/t/${slug}/leads/${parsed.data.leadId}`);
  return { ok: true, message: `Lead status updated to ${parsed.data.status}.` };
}

export async function addActivityNoteAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "records.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Your role cannot log lead activities." };
    }
    throw err;
  }

  const parsed = addActivityNoteSchema.safeParse({
    leadId: formData.get("leadId"),
    type: formData.get("type") ?? "note",
    summary: formData.get("summary"),
    outcome: formData.get("outcome") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("activities").insert({
    tenant_id: ctx.tenant.id,
    lead_id: parsed.data.leadId,
    type: parsed.data.type,
    actor_id: ctx.userId,
    summary: parsed.data.summary,
    outcome: parsed.data.outcome,
  });

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}/leads/${parsed.data.leadId}`);
  return { ok: true, message: "Activity recorded on timeline." };
}
