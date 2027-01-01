import { z } from "zod";

import { TENANT_ROLES } from "@/lib/permissions/roles";
import { emailSchema } from "@/lib/validation/auth";

export const tenantRoleSchema = z.enum(TENANT_ROLES);

export const inviteMemberSchema = z.object({
  email: emailSchema,
  role: tenantRoleSchema,
});

export const updateMemberSchema = z
  .object({
    membershipId: z.uuid(),
    role: tenantRoleSchema.optional(),
    status: z.enum(["active", "disabled"]).optional(),
  })
  .refine((v) => v.role !== undefined || v.status !== undefined, {
    message: "Nothing to update",
  });

export const revokeInvitationSchema = z.object({
  invitationId: z.uuid(),
});

export const acceptInvitationSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, { message: "Invalid invitation link" }),
});
