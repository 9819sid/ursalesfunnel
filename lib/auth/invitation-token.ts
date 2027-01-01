import { createHash, randomBytes } from "node:crypto";

/**
 * Invitation tokens: 32 random bytes, base64url (43 chars). Only the SHA-256
 * hex digest is stored; public.accept_invitation() hashes the same way.
 */
export function generateInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInvitationToken(token) };
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
