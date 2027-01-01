import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ConfigError, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

const serviceKeySchema = z
  .string()
  .min(20, { message: "SUPABASE_SERVICE_ROLE_KEY is missing or too short" });

/**
 * Narrow, server-only Supabase admin client (bypasses RLS).
 * NEVER use this for normal user requests — those must use lib/supabase/server.ts.
 * Reserved for signed webhooks (Phase 3+) and explicit background jobs.
 */
export function createAdminClient(): SupabaseClient<Database> {
  const env = publicEnv();
  const parsedKey = serviceKeySchema.safeParse(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!parsedKey.success) {
    throw new ConfigError(parsedKey.error.issues.map((i) => i.message).join("; "));
  }

  return createClient<Database>(env.supabaseUrl, parsedKey.data, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
