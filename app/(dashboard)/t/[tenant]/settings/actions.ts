"use server";

import { revalidatePath } from "next/cache";

import { type ActionState, dbErrorMessage, validationError } from "@/lib/actions";
import { generateInvitationToken } from "@/lib/auth/invitation-token";
import { publicEnv } from "@/lib/env";
import { assignableRoles, canModifyMember } from "@/lib/permissions/roles";
import { ForbiddenError, requireTenantCapability } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";
import {
  inviteMemberSchema,
  revokeInvitationSchema,
  updateMemberSchema,
} from "@/lib/validation/membership";
import { updateTenantSchema } from "@/lib/validation/tenant";

export async function updateWorkspaceSettingsAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "tenant.settings");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Only owners and admins can edit workspace settings." };
    }
    throw err;
  }

  const parsed = updateTenantSchema.safeParse({
    name: formData.get("name"),
    timezone: formData.get("timezone"),
    website: formData.get("website") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("tenants")
    .update({
      name: parsed.data.name,
      timezone: parsed.data.timezone,
      website: parsed.data.website,
    })
    .eq("id", ctx.tenant.id);

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}`, "layout");
  return { ok: true, message: "Workspace settings saved." };
}

export async function inviteMemberAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "members.manage");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Only owners and admins can invite staff." };
    }
    throw err;
  }

  const parsed = inviteMemberSchema.safeParse({
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) return validationError(parsed.error);

  if (!assignableRoles(ctx.role).includes(parsed.data.role)) {
    return { ok: false, message: "Only workspace owners can grant the owner role." };
  }

  const { token, tokenHash } = generateInvitationToken();
  const supabase = await createClient();
  const { error } = await supabase.from("invitations").insert({
    tenant_id: ctx.tenant.id,
    email: parsed.data.email,
    role: parsed.data.role,
    token_hash: tokenHash,
    invited_by: ctx.userId,
  });

  if (error) return { ok: false, message: dbErrorMessage(error) };

  const inviteUrl = `${publicEnv().appUrl}/invite/${token}`;
  revalidatePath(`/t/${slug}/settings`);

  return {
    ok: true,
    message: `Invitation created for ${parsed.data.email}. Copy and share this link (shown once):`,
    data: { inviteUrl },
  };
}

export async function updateMemberAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "members.manage");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Only owners and admins can manage members." };
    }
    throw err;
  }

  const parsed = updateMemberSchema.safeParse({
    membershipId: formData.get("membershipId"),
    role: formData.get("role") || undefined,
    status: formData.get("status") || undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("tenant_memberships")
    .select("id, role, status")
    .eq("id", parsed.data.membershipId)
    .eq("tenant_id", ctx.tenant.id)
    .maybeSingle();

  if (!target) return { ok: false, message: "Member not found in this workspace." };
  if (!canModifyMember(ctx.role, target.role)) {
    return { ok: false, message: "Only workspace owners can modify another owner." };
  }
  if (parsed.data.role && !assignableRoles(ctx.role).includes(parsed.data.role)) {
    return { ok: false, message: "Only workspace owners can assign the owner role." };
  }

  const { error } = await supabase
    .from("tenant_memberships")
    .update({
      ...(parsed.data.role ? { role: parsed.data.role } : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
    })
    .eq("id", target.id)
    .eq("tenant_id", ctx.tenant.id);

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}/settings`);
  return { ok: true, message: "Member updated." };
}

export async function revokeInvitationAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "members.manage");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Only owners and admins can revoke invitations." };
    }
    throw err;
  }

  const parsed = revokeInvitationSchema.safeParse({
    invitationId: formData.get("invitationId"),
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsed.data.invitationId)
    .eq("tenant_id", ctx.tenant.id)
    .is("accepted_at", null);

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}/settings`);
  return { ok: true, message: "Invitation revoked." };
}
