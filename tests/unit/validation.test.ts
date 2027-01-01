import { describe, expect, it } from "vitest";

import { magicLinkSchema, passwordLoginSchema, setPasswordSchema } from "@/lib/validation/auth";
import { acceptInvitationSchema, inviteMemberSchema, updateMemberSchema } from "@/lib/validation/membership";
import { createTenantSchema, slugify, slugSchema, timeZoneSchema } from "@/lib/validation/tenant";

describe("tenant validation", () => {
  it("accepts valid workspace slugs and rejects invalid ones", () => {
    expect(slugSchema.safeParse("acme-dental").success).toBe(true);
    expect(slugSchema.safeParse("a").success).toBe(true);
    expect(slugSchema.safeParse("-leading").success).toBe(false);
    expect(slugSchema.safeParse("trailing-").success).toBe(false);
    expect(slugSchema.safeParse("has space").success).toBe(false);
    expect(slugSchema.safeParse("../escape").success).toBe(false);
  });

  it("slugifies display names cleanly", () => {
    expect(slugify("Acme Dental Supply, LLC!")).toBe("acme-dental-supply-llc");
    expect(slugify("  Café   Northwind  ")).toBe("cafe-northwind");
  });

  it("validates IANA timezones", () => {
    expect(timeZoneSchema.safeParse("America/New_York").success).toBe(true);
    expect(timeZoneSchema.safeParse("UTC").success).toBe(true);
    expect(timeZoneSchema.safeParse("Mars/Olympus_Mons").success).toBe(false);
  });

  it("validates createTenantSchema including optional website", () => {
    const okEmptyWeb = createTenantSchema.safeParse({
      name: "Acme Dental",
      slug: "acme-dental",
      timezone: "UTC",
      website: "",
    });
    expect(okEmptyWeb.success).toBe(true);
    if (okEmptyWeb.success) expect(okEmptyWeb.data.website).toBeNull();

    const badProto = createTenantSchema.safeParse({
      name: "Acme Dental",
      slug: "acme-dental",
      timezone: "UTC",
      website: "javascript:alert(1)",
    });
    expect(badProto.success).toBe(false);
  });
});

describe("auth and membership validation", () => {
  it("normalises emails to lowercase", () => {
    const parsed = magicLinkSchema.parse({ email: "  Alice@LeadOps.Local " });
    expect(parsed.email).toBe("alice@leadops.local");
  });

  it("rejects empty password on login and weak passwords on setPassword", () => {
    expect(passwordLoginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(
      setPasswordSchema.safeParse({ password: "short", confirm: "short" }).success,
    ).toBe(false);
    expect(
      setPasswordSchema.safeParse({
        password: "a-very-strong-password",
        confirm: "different-password",
      }).success,
    ).toBe(false);
  });

  it("validates invite and member updates", () => {
    expect(inviteMemberSchema.safeParse({ email: "u@leadops.local", role: "operator" }).success).toBe(true);
    expect(inviteMemberSchema.safeParse({ email: "u@leadops.local", role: "platform_admin" }).success).toBe(false);
    expect(
      updateMemberSchema.safeParse({ membershipId: "00000000-0000-4000-8000-000000000001" }).success,
    ).toBe(false);
    expect(acceptInvitationSchema.safeParse({ token: "too-short" }).success).toBe(false);
  });
});
