"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { type ActionState, dbErrorMessage, validationError } from "@/lib/actions";
import { isPlatformAdmin, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createTenantSchema, slugify } from "@/lib/validation/tenant";

export async function createWorkspaceAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireUser();
  if (!(await isPlatformAdmin())) {
    return { ok: false, message: "Only LeadOps platform administrators can create workspaces." };
  }

  const rawName = String(formData.get("name") ?? "");
  const rawSlug = String(formData.get("slug") ?? "").trim() || slugify(rawName);
  const parsed = createTenantSchema.safeParse({
    name: rawName,
    slug: rawSlug,
    timezone: formData.get("timezone") ?? "UTC",
    website: formData.get("website") ?? "",
  });

  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_tenant", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_timezone: parsed.data.timezone,
    p_website: parsed.data.website,
  });

  if (error) {
    return { ok: false, message: dbErrorMessage(error) };
  }

  revalidatePath("/select-workspace");
  redirect(`/t/${parsed.data.slug}/dashboard`);
}
