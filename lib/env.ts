import { z } from "zod";

/**
 * Public (browser-safe) configuration. Each variable must be referenced
 * literally as process.env.NEXT_PUBLIC_* so Next.js can inline it.
 */
const publicEnvSchema = z.object({
  supabaseUrl: z.url({ message: "NEXT_PUBLIC_SUPABASE_URL must be a URL" }),
  supabaseAnonKey: z.string().min(20, { message: "NEXT_PUBLIC_SUPABASE_ANON_KEY is missing" }),
  appUrl: z.url().default("http://localhost:3000"),
  googleAuthEnabled: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export class ConfigError extends Error {
  override name = "ConfigError";
}

export function publicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    appUrl: process.env.NEXT_PUBLIC_APP_URL || undefined,
    googleAuthEnabled: process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED || undefined,
  });
  if (!parsed.success) {
    throw new ConfigError(
      `Supabase is not configured: ${parsed.error.issues.map((i) => i.message).join("; ")}. ` +
        "Copy .env.example to .env.local and fill in the values (see README).",
    );
  }
  return parsed.data;
}

export function hasPublicEnv(): boolean {
  try {
    publicEnv();
    return true;
  } catch {
    return false;
  }
}
