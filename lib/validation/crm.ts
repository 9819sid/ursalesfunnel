import { z } from "zod";

import { normalizeDomain, normalizeWebsite } from "@/lib/crm/normalize";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .default(null);

const optionalUrl = z
  .string()
  .trim()
  .max(2048)
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || normalizeWebsite(v) !== null, {
    message: "Enter a valid http:// or https:// URL",
  })
  .transform((v) => (v === null ? null : normalizeWebsite(v)))
  .nullable()
  .optional()
  .default(null);

export const VERIFICATION_STATUSES = ["unverified", "verified", "invalid", "unknown"] as const;
export const LEAD_STATUSES = [
  "new",
  "researching",
  "review",
  "approved",
  "rejected",
  "enrolled",
  "disqualified",
] as const;
export const CAMPAIGN_STATUSES = ["draft", "active", "paused", "completed", "archived"] as const;

export const companyInputSchema = z.object({
  name: z.string().trim().min(1, { message: "Company name is required" }).max(200),
  websiteOrDomain: z
    .string()
    .trim()
    .min(3, { message: "Website or domain is required" })
    .refine((v) => normalizeDomain(v) !== null, {
      message: "Enter a valid domain (e.g. acmedental.com)",
    }),
  industry: optionalText(120),
  sizeBand: optionalText(60),
  employeeCount: z
    .union([z.number().int().min(0).max(10_000_000), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number.parseInt(String(v).replace(/,/g, ""), 10);
      return Number.isNaN(n) ? Number.NaN : n;
    })
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0), {
      message: "Employee count must be a non-negative whole number",
    }),
  city: optionalText(120),
  region: optionalText(120),
  country: optionalText(120),
  summary: optionalText(4000),
});

export const contactInputSchema = z.object({
  companyId: z.uuid({ message: "Select a valid company" }),
  fullName: z.string().trim().min(1, { message: "Contact name is required" }).max(160),
  title: optionalText(160),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.email({ message: "Enter a valid email address" }).nullable())
    .optional()
    .default(null),
  phone: optionalText(40),
  linkedinUrl: optionalUrl,
  verificationStatus: z.enum(VERIFICATION_STATUSES).default("unverified"),
  source: optionalText(160),
});

export const evidenceInputSchema = z.object({
  entityType: z.enum(["company", "contact", "lead"]),
  entityId: z.uuid(),
  claim: z.string().trim().min(2, { message: "Describe the factual claim" }).max(1000),
  sourceUrl: z
    .string()
    .trim()
    .pipe(z.url({ protocol: /^https?$/, message: "Source URL must start with http:// or https://" })),
  sourceName: z.string().trim().min(1, { message: "Source name is required" }).max(160),
  confidence: z.coerce
    .number()
    .min(0, { message: "Confidence must be between 0 and 1" })
    .max(1, { message: "Confidence must be between 0 and 1" }),
});

export const campaignInputSchema = z.object({
  name: z.string().trim().min(2, { message: "Campaign name must be at least 2 characters" }).max(120),
  icpConfigId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.uuid().nullable())
    .optional()
    .default(null),
  status: z.enum(CAMPAIGN_STATUSES).default("draft"),
});

export const createLeadSchema = z.object({
  companyId: z.uuid({ message: "Select a company" }),
  primaryContactId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.uuid().nullable())
    .optional()
    .default(null),
  campaignId: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.uuid().nullable())
    .optional()
    .default(null),
  score: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number.parseInt(String(v), 10);
      return Number.isNaN(n) ? Number.NaN : n;
    })
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100), {
      message: "Score must be between 0 and 100",
    }),
});

export const updateLeadStatusSchema = z.object({
  leadId: z.uuid(),
  status: z.enum(LEAD_STATUSES),
  reason: optionalText(1000),
});

export const addActivityNoteSchema = z.object({
  leadId: z.uuid(),
  type: z.enum(["note", "call", "research", "review"]).default("note"),
  summary: z.string().trim().min(1, { message: "Enter a note or summary" }).max(500),
  outcome: optionalText(200),
});
