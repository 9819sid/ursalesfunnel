import { describe, expect, it } from "vitest";

import { generateInvitationToken, hashInvitationToken } from "@/lib/auth/invitation-token";
import { acceptInvitationSchema } from "@/lib/validation/membership";

describe("invitation tokens", () => {
  it("generates 43-char base64url tokens with matching 64-char sha256 hex digest", () => {
    const a = generateInvitationToken();
    const b = generateInvitationToken();

    expect(a.token).toHaveLength(43);
    expect(acceptInvitationSchema.safeParse({ token: a.token }).success).toBe(true);
    expect(a.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInvitationToken(a.token)).toBe(a.tokenHash);
    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).not.toBe(b.tokenHash);
  });
});
