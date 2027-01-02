import { ArrowRight, Layers } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { IcpEditorForm } from "@/components/research/icp-editor-form";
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
import type { IcpCriteria } from "@/lib/validation/icp";

export const metadata: Metadata = {
  title: "ICP Builder",
};

type Params = Promise<{ tenant: string }>;

export default async function ResearchConfigsPage({ params }: { params: Params }) {
  const { tenant: slug } = await params;
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();
  const editable = can(ctx.role, "icp.edit");

  const { data: rows } = await supabase
    .from("icp_configs")
    .select("id, config_key, name, version, criteria_json, created_at")
    .eq("tenant_id", ctx.tenant.id)
    .order("version", { ascending: false });

  const latestByKey = new Map<
    string,
    {
      id: string;
      configKey: string;
      name: string;
      latestVersion: number;
      versionCount: number;
      createdAt: string;
      criteria: Partial<IcpCriteria>;
    }
  >();

  for (const row of rows ?? []) {
    const existing = latestByKey.get(row.config_key);
    if (!existing) {
      latestByKey.set(row.config_key, {
        id: row.id,
        configKey: row.config_key,
        name: row.name,
        latestVersion: row.version,
        versionCount: 1,
        createdAt: row.created_at,
        criteria: (row.criteria_json ?? {}) as Partial<IcpCriteria>,
      });
    } else {
      existing.versionCount += 1;
    }
  }

  const configs = [...latestByKey.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">ICP Builder</h1>
        <p className="mt-1 text-sm text-slate-500">
          Define versioned Ideal Customer Profiles for {ctx.tenant.name}. Every edit publishes an
          immutable new version so research runs stay reproducible.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Active configurations ({configs.length})
        </h2>

        {configs.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-slate-500">
              No ICP configurations yet. Create your first ICP below.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {configs.map((cfg) => (
              <Link
                key={cfg.configKey}
                href={`/t/${slug}/research-configs/${cfg.configKey}`}
                className="group block rounded-lg border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-blue-400"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 group-hover:text-blue-700">
                      {cfg.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">{cfg.configKey}</p>
                  </div>
                  <Badge variant="info">v{cfg.latestVersion}</Badge>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(cfg.criteria.requiredIndustries ?? []).slice(0, 3).map((ind) => (
                    <Badge key={ind} variant="neutral">
                      {ind}
                    </Badge>
                  ))}
                  {(cfg.criteria.geographies ?? []).slice(0, 2).map((geo) => (
                    <Badge key={geo} variant="neutral">
                      {geo}
                    </Badge>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    {cfg.versionCount} {cfg.versionCount === 1 ? "version" : "versions"} · updated{" "}
                    {formatDateTime(cfg.createdAt, ctx.tenant.timezone)}
                  </span>
                  <span className="inline-flex items-center font-medium text-blue-600">
                    Open
                    <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {editable ? (
        <Card>
          <CardHeader>
            <CardTitle>Create new ICP configuration</CardTitle>
            <CardDescription>
              Starts a new versioned profile at v1. Use a unique config key per target segment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <IcpEditorForm slug={slug} editable={editable} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
