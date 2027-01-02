import { Building, SlidersHorizontal, UserCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/surface";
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

  const [
    { count: memberCount },
    { count: icpCount },
    { count: companyCount },
    { count: leadCount },
  ] = await Promise.all([
    supabase
      .from("tenant_memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenant.id)
      .eq("status", "active"),
    supabase
      .from("icp_configs")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenant.id),
    supabase
      .from("companies")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenant.id),
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", ctx.tenant.id),
  ]);

  const canManage = can(ctx.role, "tenant.settings");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{ctx.tenant.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Role: <span className="font-medium text-slate-700">{ROLE_LABELS[ctx.role]}</span> ·{" "}
            {ctx.tenant.timezone}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/t/${slug}/companies`} className={buttonVariants({ variant: "outline" })}>
            Companies &amp; CSV Import
          </Link>
          <Link href={`/t/${slug}/leads`} className={buttonVariants()}>
            Open Leads
          </Link>
          {canManage ? (
            <Link href={`/t/${slug}/settings`} className={buttonVariants({ variant: "ghost" })}>
              Settings
            </Link>
          ) : null}
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href={`/t/${slug}/research-configs`} className="block">
          <Card className="transition-colors hover:border-blue-400">
            <CardContent className="flex items-center gap-3 py-4">
              <SlidersHorizontal className="h-5 w-5 text-blue-600" aria-hidden="true" />
              <div>
                <p className="text-xs text-slate-500">ICP versions</p>
                <p className="text-xl font-semibold text-slate-900">{icpCount ?? 0}</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href={`/t/${slug}/companies`} className="block">
          <Card className="transition-colors hover:border-blue-400">
            <CardContent className="flex items-center gap-3 py-4">
              <Building className="h-5 w-5 text-slate-700" aria-hidden="true" />
              <div>
                <p className="text-xs text-slate-500">Companies</p>
                <p className="text-xl font-semibold text-slate-900">{companyCount ?? 0}</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href={`/t/${slug}/leads`} className="block">
          <Card className="transition-colors hover:border-blue-400">
            <CardContent className="flex items-center gap-3 py-4">
              <UserCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <div>
                <p className="text-xs text-slate-500">Leads</p>
                <p className="text-xl font-semibold text-slate-900">{leadCount ?? 0}</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href={`/t/${slug}/settings`} className="block">
          <Card className="transition-colors hover:border-blue-400">
            <CardContent className="flex items-center gap-3 py-4">
              <Users className="h-5 w-5 text-slate-600" aria-hidden="true" />
              <div>
                <p className="text-xs text-slate-500">Active staff</p>
                <p className="text-xl font-semibold text-slate-900">{memberCount ?? 0}</p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </section>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Phase 2 — CRM Core active</CardTitle>
              <CardDescription>
                Versioned ICP builder, deduplicated companies &amp; contacts, CSV dry-run/commit
                import, sourced evidence, lead pipeline and activity timelines are live.
              </CardDescription>
            </div>
            <Badge variant="success">M2 Ready</Badge>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Next milestone: Phase 3 connects the backend-only n8n dispatch/callback bridge with
          idempotency, execution tracking and mock workflow runs.
        </CardContent>
      </Card>
    </div>
  );
}
