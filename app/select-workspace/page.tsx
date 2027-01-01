import { ArrowRight, Building2, LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { signOut } from "@/app/(auth)/login/actions";
import { CreateWorkspaceForm } from "@/components/customers/create-workspace-form";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/surface";
import { requireProfile } from "@/lib/auth/session";
import { ROLE_LABELS, type TenantRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Select workspace",
};

type WorkspaceItem = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  status: string;
  role: TenantRole;
};

export default async function SelectWorkspacePage() {
  const profile = await requireProfile();
  const supabase = await createClient();

  const { data: memberships } = await supabase
    .from("tenant_memberships")
    .select("role, status, tenants ( id, name, slug, timezone, status )")
    .eq("user_id", profile.id)
    .eq("status", "active");

  const workspaces: WorkspaceItem[] = (memberships ?? [])
    .filter((m): m is typeof m & { tenants: NonNullable<typeof m.tenants> } => Boolean(m.tenants))
    .filter((m) => m.tenants.status !== "archived")
    .map((m) => ({
      id: m.tenants.id,
      name: m.tenants.name,
      slug: m.tenants.slug,
      timezone: m.tenants.timezone,
      status: m.tenants.status,
      role: m.role,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const canCreateWorkspace = profile.platform_role === "platform_admin";

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            LeadOps Intelligence
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Customer workspaces</h1>
          <p className="mt-1 text-sm text-slate-500">
            Signed in as <span className="font-medium text-slate-700">{profile.email}</span>
            {canCreateWorkspace ? " · Platform Admin" : ""}
          </p>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </form>
      </header>

      <section className="mt-8 space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Your assigned workspaces ({workspaces.length})
        </h2>

        {workspaces.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-slate-600">
              You are not assigned to any customer workspace yet. Ask a workspace owner or LeadOps
              administrator for an invitation link.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {workspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/t/${ws.slug}/dashboard`}
                className="group block rounded-lg border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-blue-400"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-900 group-hover:text-blue-700">
                        {ws.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        /{ws.slug} · {ws.timezone}
                      </p>
                    </div>
                  </div>
                  <Badge variant="info">{ROLE_LABELS[ws.role]}</Badge>
                </div>
                <div className="mt-4 flex items-center justify-end text-xs font-medium text-blue-600">
                  Open workspace
                  <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {canCreateWorkspace ? (
        <section className="mt-10">
          <Card>
            <CardHeader>
              <CardTitle>Create a customer workspace</CardTitle>
              <CardDescription>
                Platform administrators can provision new isolated customer workspaces. You will be
                added as the initial owner.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CreateWorkspaceForm />
            </CardContent>
          </Card>
        </section>
      ) : null}
    </main>
  );
}
