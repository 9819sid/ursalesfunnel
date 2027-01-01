import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { requireProfile } from "@/lib/auth/session";
import { getTenantContext } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Params = Promise<{ tenant: string }>;

export default async function TenantLayout({
  params,
  children,
}: {
  params: Params;
  children: ReactNode;
}) {
  const { tenant: slug } = await params;
  const [ctx, profile, supabase] = await Promise.all([
    getTenantContext(slug),
    requireProfile(),
    createClient(),
  ]);

  const { data: memberships } = await supabase
    .from("tenant_memberships")
    .select("tenants ( slug, name, status )")
    .eq("user_id", profile.id)
    .eq("status", "active");

  const workspaces = (memberships ?? [])
    .filter((m): m is typeof m & { tenants: NonNullable<typeof m.tenants> } => Boolean(m.tenants))
    .filter((m) => m.tenants.status !== "archived")
    .map((m) => ({ slug: m.tenants.slug, name: m.tenants.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <AppShell
      tenantSlug={ctx.tenant.slug}
      tenantName={ctx.tenant.name}
      role={ctx.role}
      userEmail={profile.email}
      workspaces={workspaces}
    >
      {children}
    </AppShell>
  );
}
