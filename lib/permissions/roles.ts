/**
 * Role & capability model. Mirrors the permission matrix in
 * docs/implementation-plan.md §C. RLS policies enforce the same rules in the
 * database; this module drives UI and server-side checks.
 */

export const TENANT_ROLES = ["owner", "admin", "manager", "operator", "viewer"] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export const ROLE_LABELS: Record<TenantRole, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  operator: "Operator",
  viewer: "Viewer",
};

const ALL: readonly TenantRole[] = TENANT_ROLES;
const ADMINS: readonly TenantRole[] = ["owner", "admin"];
const MANAGERS: readonly TenantRole[] = ["owner", "admin", "manager"];
const OPERATORS: readonly TenantRole[] = ["owner", "admin", "manager", "operator"];

export const CAPABILITIES = {
  "tenant.view": ALL,
  "tenant.settings": ADMINS,
  "members.manage": ADMINS,
  "audit.view": ADMINS,
  "icp.edit": MANAGERS,
  "research.run": OPERATORS,
  "records.edit": OPERATORS,
  "leads.review": MANAGERS,
  "campaigns.manage": MANAGERS,
  "drafts.edit": OPERATORS,
  "drafts.approve": MANAGERS,
  "email.send": MANAGERS,
  "tasks.complete": OPERATORS,
  "data.export": MANAGERS,
  "suppressions.manage": MANAGERS,
} as const satisfies Record<string, readonly TenantRole[]>;

export type Capability = keyof typeof CAPABILITIES;

export function isTenantRole(value: unknown): value is TenantRole {
  return typeof value === "string" && (TENANT_ROLES as readonly string[]).includes(value);
}

export function can(role: TenantRole | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly TenantRole[]).includes(role);
}

/** Roles the actor may grant. Only owners may grant (or modify) the owner role. */
export function assignableRoles(actor: TenantRole): TenantRole[] {
  if (actor === "owner") return [...TENANT_ROLES];
  if (actor === "admin") return TENANT_ROLES.filter((r) => r !== "owner");
  return [];
}

/** Whether the actor may change/disable a member currently holding targetRole. */
export function canModifyMember(actor: TenantRole, targetRole: TenantRole): boolean {
  if (!can(actor, "members.manage")) return false;
  return actor === "owner" || targetRole !== "owner";
}
