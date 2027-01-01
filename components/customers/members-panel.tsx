"use client";

import { useActionState } from "react";

import {
  inviteMemberAction,
  revokeInvitationAction,
  updateMemberAction,
} from "@/app/(dashboard)/t/[tenant]/settings/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert, Badge } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";
import {
  assignableRoles,
  canModifyMember,
  ROLE_LABELS,
  type TenantRole,
} from "@/lib/permissions/roles";
import type { MembershipStatus } from "@/types/database";

export type MemberRow = {
  id: string;
  userId: string;
  email: string;
  fullName: string | null;
  role: TenantRole;
  status: MembershipStatus;
};

export type InvitationRow = {
  id: string;
  email: string;
  role: TenantRole;
  expiresAt: string;
};

type Props = {
  slug: string;
  actorRole: TenantRole;
  actorUserId: string;
  members: MemberRow[];
  pendingInvitations: InvitationRow[];
};

function MemberEditorRow({
  slug,
  actorRole,
  actorUserId,
  member,
}: {
  slug: string;
  actorRole: TenantRole;
  actorUserId: string;
  member: MemberRow;
}) {
  const boundAction = updateMemberAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  const editable = canModifyMember(actorRole, member.role);
  const roles = assignableRoles(actorRole);
  const isSelf = member.userId === actorUserId;

  return (
    <tr className="border-t border-slate-100">
      <td className="py-3 pr-4">
        <p className="text-sm font-medium text-slate-900">
          {member.fullName || member.email}
          {isSelf ? <span className="ml-1.5 text-xs text-slate-400">(you)</span> : null}
        </p>
        <p className="text-xs text-slate-500">{member.email}</p>
        {state.message ? (
          <p className={`mt-1 text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
            {state.message}
          </p>
        ) : null}
      </td>
      <td className="py-3 pr-4">
        <Badge variant={member.status === "active" ? "success" : "neutral"}>{member.status}</Badge>
      </td>
      <td className="py-3">
        {editable ? (
          <form action={action} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="membershipId" value={member.id} />
            <Select
              name="role"
              defaultValue={member.role}
              aria-label={`Role for ${member.email}`}
              className="h-8 w-32 text-xs"
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
            <Select
              name="status"
              defaultValue={member.status}
              aria-label={`Status for ${member.email}`}
              className="h-8 w-28 text-xs"
            >
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
            <Button type="submit" size="sm" variant="outline" disabled={pending}>
              {pending ? "Saving…" : "Update"}
            </Button>
          </form>
        ) : (
          <Badge variant="info">{ROLE_LABELS[member.role]}</Badge>
        )}
      </td>
    </tr>
  );
}

function RevokeInviteButton({ slug, invitationId }: { slug: string; invitationId: string }) {
  const boundAction = revokeInvitationAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="invitationId" value={invitationId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Revoking…" : "Revoke"}
      </Button>
      {state.message && !state.ok ? (
        <span className="text-xs text-red-600">{state.message}</span>
      ) : null}
    </form>
  );
}

export function MembersPanel({
  slug,
  actorRole,
  actorUserId,
  members,
  pendingInvitations,
}: Props) {
  const boundInvite = inviteMemberAction.bind(null, slug);
  const [inviteState, inviteAction, invitePending] = useActionState(boundInvite, initialActionState);

  const canManage = assignableRoles(actorRole).length > 0;
  const grantable = assignableRoles(actorRole);

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="pb-2 pr-4">Staff member</th>
              <th className="pb-2 pr-4">Status</th>
              <th className="pb-2">Role &amp; access</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <MemberEditorRow
                key={member.id}
                slug={slug}
                actorRole={actorRole}
                actorUserId={actorUserId}
                member={member}
              />
            ))}
          </tbody>
        </table>
      </div>

      {canManage ? (
        <div className="border-t border-slate-200 pt-6">
          <h3 className="text-sm font-semibold text-slate-900">Invite staff member</h3>
          <p className="mt-1 text-xs text-slate-500">
            Generates a single-use link valid for 7 days. The token is hashed in the database and
            only displayed once.
          </p>

          <form action={inviteAction} className="mt-4 space-y-3">
            {inviteState.message ? (
              <Alert variant={inviteState.ok ? "success" : "danger"}>
                <p>{inviteState.message}</p>
                {inviteState.data?.inviteUrl ? (
                  <code className="mt-2 block break-all rounded bg-white/80 px-2 py-1 text-xs text-slate-900">
                    {inviteState.data.inviteUrl}
                  </code>
                ) : null}
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-60 flex-1 space-y-1">
                <Label htmlFor="invite-email">Staff email</Label>
                <Input
                  id="invite-email"
                  name="email"
                  type="email"
                  required
                  placeholder="teammate@leadops.local"
                />
              </div>
              <div className="w-40 space-y-1">
                <Label htmlFor="invite-role">Role</Label>
                <Select id="invite-role" name="role" defaultValue="operator">
                  {grantable.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" disabled={invitePending}>
                {invitePending ? "Creating…" : "Create invite link"}
              </Button>
            </div>
          </form>

          {pendingInvitations.length > 0 ? (
            <div className="mt-6">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Pending invitations ({pendingInvitations.length})
              </h4>
              <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                {pendingInvitations.map((inv) => (
                  <li
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{inv.email}</span>{" "}
                      <Badge variant="neutral">{ROLE_LABELS[inv.role]}</Badge>
                    </div>
                    <RevokeInviteButton slug={slug} invitationId={inv.id} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
