"use server";

import { redirect } from "next/navigation";

import { type ActionState, validationError } from "@/lib/actions";
import { safeNextPath } from "@/lib/auth/redirect";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { magicLinkSchema, passwordLoginSchema } from "@/lib/validation/auth";

export async function loginWithPassword(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = passwordLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { ok: false, message: "Invalid email or password." };
  }

  redirect(safeNextPath(parsed.data.next));
}

export async function loginWithMagicLink(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = magicLinkSchema.safeParse({
    email: formData.get("email"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  const env = publicEnv();
  const next = safeNextPath(parsed.data.next);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${env.appUrl}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    return { ok: false, message: "Could not send sign-in link. Please try again." };
  }

  return {
    ok: true,
    message: `If an account is enabled for ${parsed.data.email}, a sign-in link has been sent.`,
  };
}

export async function loginWithGoogle(formData: FormData): Promise<void> {
  const env = publicEnv();
  if (!env.googleAuthEnabled) {
    redirect("/login?error=google_disabled");
  }

  const next = safeNextPath(typeof formData.get("next") === "string" ? String(formData.get("next")) : null);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${env.appUrl}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error || !data.url) {
    redirect("/login?error=oauth_start_failed");
  }

  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
