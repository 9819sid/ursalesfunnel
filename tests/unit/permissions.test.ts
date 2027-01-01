import { describe, expect, it } from "vitest";

import {
  assignableRoles,
  can,
  canModifyMember,
  isTenantRole,
  TENANT_ROLES,
  type Capability,
} from "@/lib/permissions/roles";

describe("role permission matrix", () => {
  it("recognises only the 5 workspace roles", () => {
    for (const r of TENANT_ROLES) expect(isTenantRole(r)).toBe(true);
    expect(isTenantRole("platform_admin")).toBe(false);
    expect(isTenantRole("superadmin")).toBe(false);
    expect(isTenantRole(null)).toBe(false);
  });

  it("denies everything for null/undefined roles", () => {
    expect(can(null, "tenant.view")).toBe(false);
    expect(can(undefined, "tenant.view")).toBe(false);
  });

  it("enforces viewer as strictly read-only", () => {
    expect(can("viewer", "tenant.view")).toBe(true);
    const writeCapabilities: Capability[] = [
      "tenant.settings",
      "members.manage",
      "audit.view",
      "icp.edit",
      "research.run",
      "records.edit",
      "leads.review",
      "campaigns.manage",
      "drafts.edit",
      "drafts.approve",
      "email.send",
      "tasks.complete",
      "data.export",
      "suppressions.manage",
    ];
    for (const cap of writeCapabilities) {
      expect(can("viewer", cap)).toBe(false);
    }
  });

  it("lets operators work records/runs/drafts/tasks but never approve, send or manage workspace", () => {
    expect(can("operator", "research.run")).toBe(true);
    expect(can("operator", "records.edit")).toBe(true);
    expect(can("operator", "drafts.edit")).toBe(true);
    expect(can("operator", "tasks.complete")).toBe(true);

    expect(can("operator", "leads.review")).toBe(false);
    expect(can("operator", "drafts.approve")).toBe(false);
    expect(can("operator", "email.send")).toBe(false);
    expect(can("operator", "members.manage")).toBe(false);
    expect(can("operator", "audit.view")).toBe(false);
  });

  it("restricts audit log and member management to owners and admins", () => {
    expect(can("manager", "members.manage")).toBe(false);
    expect(can("manager", "audit.view")).toBe(false);
    expect(can("admin", "members.manage")).toBe(true);
    expect(can("admin", "audit.view")).toBe(true);
    expect(can("owner", "members.manage")).toBe(true);
    expect(can("owner", "audit.view")).toBe(true);
  });

  it("prevents admins from granting or modifying the owner role", () => {
    expect(assignableRoles("owner")).toEqual(["owner", "admin", "manager", "operator", "viewer"]);
    expect(assignableRoles("admin")).toEqual(["admin", "manager", "operator", "viewer"]);
    expect(assignableRoles("manager")).toEqual([]);

    expect(canModifyMember("admin", "owner")).toBe(false);
    expect(canModifyMember("admin", "admin")).toBe(true);
    expect(canModifyMember("owner", "owner")).toBe(true);
    expect(canModifyMember("manager", "operator")).toBe(false);
  });
});
