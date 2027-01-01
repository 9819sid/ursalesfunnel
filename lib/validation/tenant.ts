import { z } from "zod";

/** Must match the CHECK constraint on public.tenants.slug. */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(SLUG_PATTERN, {
    message: "Use 1–48 lowercase letters, numbers or hyphens (not at the start or end)",
  });

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .refine(isValidTimeZone, { message: "Unknown time zone" });

const websiteSchema = z
  .string()
  .trim()
  .max(2048)
  .transform((v) => (v === "" ? null : v))
  .pipe(
    z
      .url({ protocol: /^https?$/, message: "Enter a full URL starting with http:// or https://" })
      .nullable(),
  );

export const tenantNameSchema = z.string().trim().min(2, { message: "Use at least 2 characters" }).max(120);

export const createTenantSchema = z.object({
  name: tenantNameSchema,
  slug: slugSchema,
  timezone: timeZoneSchema,
  website: websiteSchema,
});

export const updateTenantSchema = z.object({
  name: tenantNameSchema,
  timezone: timeZoneSchema,
  website: websiteSchema,
});

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}
