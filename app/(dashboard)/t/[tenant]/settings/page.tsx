import type { Metadata } from "next";

import {
  MembersPanel,
  type InvitationRow,
  type MemberRow,
} from "@/components/customers/members-panel";
import { WorkspaceSettingsForm } from "@/components/customers/workspace-settings-form";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/surface";
import { can } from "@/lib/permissions/roles";
import { getTenantContext } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Workspace settings",
};

type Params = Promise<{ tenant: string }>;

export default async function SettingsPage({ params }: { params: Params }) {
  const { tenant: slug } = await params;
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();

  const canManage = can(ctx.role, "members.manage");
  const canViewAudit = can(ctx.role, "audit.view");

  const { data: rawMembers } = await supabase
    .from("tenant_memberships")
    .select("id, user_id, role, status, profiles ( email, full_name )")
    .eq("tenant_id", ctx.tenant.id)
    .order("created_at", { ascending: true });

  const members: MemberRow[] = (rawMembers ?? []).map((m) => ({
    id: m.id,
    userId: m.user_id,
    email: m.profiles?.email ?? "unknown",
    fullName: m.profiles?.full_name ?? null,
    role: m.role,
    status: m.status,
  }));

  let pendingInvitations: InvitationRow[] = [];
  if (canManage) {
    const { data: rawInvites } = await supabase
      .from("invitations")
      .select("id, email, role, expires_at")
      .eq("tenant_id", ctx.tenant.id)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });

    pendingInvitations = (rawInvites ?? []).map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      expiresAt: inv.expires_at,
    }));
  }

  let auditLogs: {
    id: string;
    action: string;
    entity_type: string;
    created_at: string;
    actorEmail: string;
  }[] = [];

  if (canViewAudit) {
    const { data: rawAudit } = await supabase
      .from("audit_logs")
      .select("id, action, entity_type, created_at, profiles ( email )")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(20);

    auditLogs = (rawAudit ?? []).map((a) => ({
      id: a.id,
      action: a.action,
      entity_type: a.entity_type,
      created_at: a.created_at,
      actorEmail: a.profiles?.email ?? "system",
    }));
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Workspace settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage customer workspace details, staff assignments and audit history.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>Customer workspace metadata and default scheduling timezone.</CardDescription>
        </CardHeader>
        <CardContent>
          <WorkspaceSettingsForm
            slug={ctx.tenant.slug}
            name={ctx.tenant.name}
            website={ctx.tenant.website}
            timezone={ctx.tenant.timezone}
            editable={can(ctx.role, "tenant.settings")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Staff &amp; roles</CardTitle>
          <CardDescription>
            Staff members only see customer workspaces they are assigned to. Every workspace must
            keep at least one active owner.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MembersPanel
            slug={ctx.tenant.slug}
            actorRole={ctx.role}
            actorUserId={ctx.userId}
            members={members}
            pendingInvitations={pendingInvitations}
          />
        </CardContent>
      </Card>

      {canViewAudit ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent audit log</CardTitle>
            <CardDescription>
              Append-only record of workspace, membership and invitation changes (last 20 events).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="pb-2 pr-4">When ({ctx.tenant.timezone})</th>
                      <th className="pb-2 pr-4">Action</th>
                      <th className="pb-2 pr-4">Entity</th>
                      <th className="pb-2">Actor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((row) => (
                      <tr key={row.id} className="border-t border-slate-100">
                        <td className="py-2 pr-4 text-xs text-slate-500">
                          {formatDateTime(row.created_at, ctx.tenant.timezone)}
                        </td>
                        <td className="py-2 pr-4">
                          <Badge variant="neutral">{row.action}</Badge>
                        </td>
                        <td className="py-2 pr-4 font-mono text-xs text-slate-700">
                          {row.entity_type}
                        </td>
                        <td className="py-2 text-xs text-slate-700">{row.actorEmail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
