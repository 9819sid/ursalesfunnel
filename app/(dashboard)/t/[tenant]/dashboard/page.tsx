import { ShieldCheck, Users, Globe, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/surface";
import { can, ROLE_LABELS } from "@/lib/permissions/roles";
import { getTenantContext } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Dashboard",
};

type Params = Promise<{ tenant: string }>;

export default async function TenantDashboardPage({ params }: { params: Params }) {
  const { tenant: slug } = await params;
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();

  const { count: memberCount } = await supabase
    .from("tenant_memberships")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", ctx.tenant.id)
    .eq("status", "active");

  const canManage = can(ctx.role, "tenant.settings");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{ctx.tenant.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Workspace slug <code className="rounded bg-slate-100 px-1.5 py-0.5">{ctx.tenant.slug}</code>
          </p>
        </div>
        {canManage ? (
          <Link
            href={`/t/${ctx.tenant.slug}/settings`}
            className={buttonVariants({ variant: "outline" })}
          >
            Workspace settings &amp; team
          </Link>
        ) : null}
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 py-4">
            <ShieldCheck className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Your role</p>
              <p className="text-base font-semibold text-slate-900">{ROLE_LABELS[ctx.role]}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-4">
            <Users className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Active staff</p>
              <p className="text-base font-semibold text-slate-900">{memberCount ?? 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-4">
            <Clock className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <div>
              <p className="text-xs text-slate-500">Timezone</p>
              <p className="text-base font-semibold text-slate-900">{ctx.tenant.timezone}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-4">
            <Globe className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Website</p>
              <p className="truncate text-sm font-medium text-slate-900">
                {ctx.tenant.website ?? "Not set"}
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Phase 1 — Secure foundation active</CardTitle>
              <CardDescription>
                Tenant isolation, Row Level Security, staff authentication, roles, invitations and
                audit logging are live for this workspace.
              </CardDescription>
            </div>
            <Badge variant="success">M1 Ready</Badge>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          CRM entities (ICP builder, companies, contacts, leads), the n8n workflow bridge, research
          runs, campaigns, tasks and reports will be enabled in Phases 2–7 as each milestone is
          reviewed and approved.
        </CardContent>
      </Card>
    </div>
  );
}
