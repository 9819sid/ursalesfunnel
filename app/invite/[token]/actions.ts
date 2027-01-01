"use server";

import { redirect } from "next/navigation";

import { type ActionState, dbErrorMessage, validationError } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { acceptInvitationSchema } from "@/lib/validation/membership";

export async function acceptInvitationAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireUser();

  const parsed = acceptInvitationSchema.safeParse({
    token: formData.get("token"),
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { data: tenantId, error } = await supabase.rpc("accept_invitation", {
    p_token: parsed.data.token,
  });

  if (error || !tenantId) {
    return { ok: false, message: dbErrorMessage(error) };
  }

  const { data: tenant } = await supabase
    .from("tenants")
    .select("slug")
    .eq("id", tenantId)
    .maybeSingle();

  if (tenant?.slug) {
    redirect(`/t/${tenant.slug}/dashboard`);
  }
  redirect("/select-workspace");
}
