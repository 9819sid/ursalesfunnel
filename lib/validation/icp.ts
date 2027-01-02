import { z } from "zod";

import { slugSchema } from "@/lib/validation/tenant";

/** Splits comma- or newline-separated values into a clean deduplicated list. */
export function parseTagList(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(/[\n,]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export const icpCriteriaSchema = z.object({
  requiredIndustries: z.array(z.string().min(1).max(100)).default([]),
  preferredIndustries: z.array(z.string().min(1).max(100)).default([]),
  geographies: z.array(z.string().min(1).max(120)).default([]),
  radiusMiles: z.number().int().min(0).max(5000).nullable().default(null),
  sizeBands: z.array(z.string().min(1).max(40)).default([]),
  targetRoles: z.array(z.string().min(1).max(100)).default([]),
  buyingSignals: z.array(z.string().min(1).max(160)).default([]),
});

export const icpExclusionsSchema = z.object({
  industries: z.array(z.string().min(1).max(100)).default([]),
  domains: z.array(z.string().min(1).max(160)).default([]),
  geographies: z.array(z.string().min(1).max(120)).default([]),
  keywords: z.array(z.string().min(1).max(100)).default([]),
});

export const icpWeightsSchema = z.object({
  industry: z.number().int().min(0).max(100).default(25),
  geography: z.number().int().min(0).max(100).default(15),
  size: z.number().int().min(0).max(100).default(20),
  roles: z.number().int().min(0).max(100).default(20),
  signals: z.number().int().min(0).max(100).default(20),
  reviewThreshold: z.number().int().min(0).max(100).default(60),
});

export const icpConfigInputSchema = z
  .object({
    configKey: slugSchema,
    name: z.string().trim().min(2, { message: "Use at least 2 characters" }).max(120),
    criteria: icpCriteriaSchema,
    exclusions: icpExclusionsSchema,
    weights: icpWeightsSchema,
    customQuestions: z.array(z.string().trim().min(3).max(240)).max(20).default([]),
    notes: z
      .string()
      .trim()
      .max(1000)
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .default(null),
  })
  .refine(
    (data) => {
      const sum =
        data.weights.industry +
        data.weights.geography +
        data.weights.size +
        data.weights.roles +
        data.weights.signals;
      return sum === 100;
    },
    {
      message: "Scoring weights (industry + geography + size + roles + signals) must sum to 100",
      path: ["weights"],
    },
  );

export type IcpCriteria = z.infer<typeof icpCriteriaSchema>;
export type IcpExclusions = z.infer<typeof icpExclusionsSchema>;
export type IcpWeights = z.infer<typeof icpWeightsSchema>;
export type IcpConfigInput = z.infer<typeof icpConfigInputSchema>;
