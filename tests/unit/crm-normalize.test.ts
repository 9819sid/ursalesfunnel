import { describe, expect, it } from "vitest";

import {
  deriveSizeBand,
  formatLocation,
  mergeCompanyFields,
  mergeContactFields,
  normalizeDomain,
  normalizeEmail,
  normalizeWebsite,
} from "@/lib/crm/normalize";

describe("CRM normalization & deduplication helpers", () => {
  it("normalizes domains consistently across URLs, www prefixes, ports and paths", () => {
    expect(normalizeDomain("https://WWW.AcmeDental.com/about?ref=1")).toBe("acmedental.com");
    expect(normalizeDomain("http://sub.acmedental.co.uk:8080/")).toBe("sub.acmedental.co.uk");
    expect(normalizeDomain("acmedental.com.")).toBe("acmedental.com");
    expect(normalizeDomain("alice@acmedental.com")).toBe("acmedental.com");
    expect(normalizeDomain("not a domain")).toBeNull();
    expect(normalizeDomain("localhost")).toBeNull();
  });

  it("normalizes websites and rejects non-http protocols", () => {
    expect(normalizeWebsite("acmedental.com")).toBe("https://acmedental.com/");
    expect(normalizeWebsite("http://acmedental.com/team")).toBe("http://acmedental.com/team");
    expect(normalizeWebsite("javascript:alert(1)")).toBeNull();
  });

  it("normalizes emails and derives size bands", () => {
    expect(normalizeEmail("  Priya@BrightSmile.COM ")).toBe("priya@brightsmile.com");
    expect(normalizeEmail("invalid-email")).toBeNull();
    expect(deriveSizeBand(8)).toBe("1-10");
    expect(deriveSizeBand(42)).toBe("11-50");
    expect(deriveSizeBand(135)).toBe("51-200");
    expect(deriveSizeBand(1500)).toBe("1000+");
    expect(deriveSizeBand(null)).toBeNull();
  });

  it("merges company and contact fields without clobbering existing values with blanks", () => {
    const mergedCo = mergeCompanyFields(
      {
        name: "BrightSmile Dental",
        website: "https://brightsmile.com",
        industry: "Dental Clinics",
        size_band: "11-50",
        employee_count: 42,
        location_json: { city: "New York", region: "NY", country: "USA" },
      },
      {
        name: "BrightSmile Dental Group",
        website: null,
        industry: "",
        employee_count: null,
        location_json: { city: "", region: "NY", country: null },
      },
    );

    expect(mergedCo.name).toBe("BrightSmile Dental Group");
    expect(mergedCo.website).toBe("https://brightsmile.com");
    expect(mergedCo.industry).toBe("Dental Clinics");
    expect(mergedCo.employee_count).toBe(42);
    expect(formatLocation(mergedCo.location_json)).toBe("New York, NY, USA");

    const mergedCt = mergeContactFields(
      {
        full_name: "Dr. Priya Patel",
        title: "Practice Manager",
        phone: "+1-212-555-0140",
        linkedin_url: "https://linkedin.com/in/priya",
        source: "research",
      },
      {
        full_name: "Dr. Priya Patel",
        title: null,
        phone: "",
        linkedin_url: null,
      },
    );
    expect(mergedCt.title).toBe("Practice Manager");
    expect(mergedCt.phone).toBe("+1-212-555-0140");
    expect(mergedCt.linkedin_url).toBe("https://linkedin.com/in/priya");
  });
});
