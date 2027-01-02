import { describe, expect, it } from "vitest";

import { evidenceInputSchema } from "@/lib/validation/crm";
import { icpConfigInputSchema, parseTagList } from "@/lib/validation/icp";

describe("ICP and CRM validation", () => {
  it("deduplicates tag lists across commas and newlines", () => {
    expect(parseTagList("Dental, Orthodontics\ndental,  DSOs ")).toEqual([
      "Dental",
      "Orthodontics",
      "DSOs",
    ]);
  });

  it("requires ICP scoring weights to sum to exactly 100", () => {
    const base = {
      configKey: "us-dental",
      name: "US Dental",
      criteria: {
        requiredIndustries: ["Dental Clinics"],
        preferredIndustries: [],
        geographies: ["New York"],
        radiusMiles: 50,
        sizeBands: ["11-50"],
        targetRoles: ["Practice Manager"],
        buyingSignals: ["Hiring"],
      },
      exclusions: { industries: [], domains: [], geographies: [], keywords: [] },
      customQuestions: ["How many chairs?"],
      notes: "v1",
    };

    expect(
      icpConfigInputSchema.safeParse({
        ...base,
        weights: { industry: 25, geography: 15, size: 20, roles: 20, signals: 20, reviewThreshold: 60 },
      }).success,
    ).toBe(true);

    expect(
      icpConfigInputSchema.safeParse({
        ...base,
        weights: { industry: 30, geography: 15, size: 20, roles: 20, signals: 20, reviewThreshold: 60 },
      }).success,
    ).toBe(false);
  });

  it("requires source URL, source name and valid confidence [0,1] on evidence", () => {
    expect(
      evidenceInputSchema.safeParse({
        entityType: "company",
        entityId: "00000000-0000-4000-8000-000000000001",
        claim: "Operates 4 locations",
        sourceUrl: "https://example.com/locations",
        sourceName: "Company Website",
        confidence: 0.9,
      }).success,
    ).toBe(true);

    expect(
      evidenceInputSchema.safeParse({
        entityType: "company",
        entityId: "00000000-0000-4000-8000-000000000001",
        claim: "Operates 4 locations",
        sourceUrl: "not-a-url",
        sourceName: "Company Website",
        confidence: 1.5,
      }).success,
    ).toBe(false);
  });
});
