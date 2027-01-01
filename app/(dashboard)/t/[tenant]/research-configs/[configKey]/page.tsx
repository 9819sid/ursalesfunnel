import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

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
import type { IcpCriteria, IcpExclusions, IcpWeights } from "@/lib/validation/icp";

export const metadata: Metadata = {
  title: "Edit ICP configuration",
};

type Params = Promise<{ tenant: string; configKey: string }>;

export default async function IcpDetailPage({ params }: { params: Params }) {
  const { tenant: slug, configKey } = await params;
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();
  const editable = can(ctx.role, "icp.edit");

  const { data: versions } = await supabase
    .from("icp_configs")
    .select(
      "id, config_key, name, version, criteria_json, exclusions_json, weights_json, custom_questions_json, notes, created_at, profiles ( email )",
    )
    .eq("tenant_id", ctx.tenant.id)
    .eq("config_key", configKey)
    .order("version", { ascending: false });

  const latest = versions?.[0];
  if (!latest) notFound();

  const criteria = (latest.criteria_json ?? {}) as Partial<IcpCriteria>;
  const exclusions = (latest.exclusions_json ?? {}) as Partial<IcpExclusions>;
  const weights = (latest.weights_json ?? {}) as Partial<IcpWeights>;
  const customQuestions = Array.isArray(latest.custom_questions_json)
    ? latest.custom_questions_json.filter((q): q is string => typeof q === "string")
    : [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/t/${slug}/research-configs`}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to ICP configurations
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{latest.name}</h1>
          <Badge variant="info">Latest: v{latest.version}</Badge>
          <code className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {latest.config_key}
          </code>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Publish new version (v{latest.version + 1})</CardTitle>
          <CardDescription>
            Pre-filled from v{latest.version}. Saving inserts an immutable v{latest.version + 1}{" "}
            snapshot without altering past research runs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <IcpEditorForm
            slug={slug}
            lockKey
            editable={editable}
            initial={{
              configKey: latest.config_key,
              name: latest.name,
              version: latest.version,
              criteria,
              exclusions,
              weights,
              customQuestions,
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Version history ({versions.length})</CardTitle>
          <CardDescription>Immutable snapshots stored in PostgreSQL.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {versions.map((ver) => {
              const w = (ver.weights_json ?? {}) as Partial<IcpWeights>;
              const c = (ver.criteria_json ?? {}) as Partial<IcpCriteria>;
              return (
                <div
                  key={ver.id}
                  className="rounded-md border border-slate-200 bg-slate-50/60 p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={ver.version === latest.version ? "success" : "neutral"}>
                        v{ver.version}
                      </Badge>
                      <span className="font-medium text-slate-900">{ver.name}</span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {formatDateTime(ver.created_at, ctx.tenant.timezone)} ·{" "}
                      {ver.profiles?.email ?? "system"}
                    </span>
                  </div>
                  {ver.notes ? <p className="mt-2 text-xs text-slate-700">{ver.notes}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      Industries: {(c.requiredIndustries ?? []).join(", ") || "Any"}
                    </span>
                    <span>Geographies: {(c.geographies ?? []).join(", ") || "Any"}</span>
                    <span>
                      Weights: Ind {w.industry ?? 0} / Geo {w.geography ?? 0} / Size {w.size ?? 0} /
                      Roles {w.roles ?? 0} / Signals {w.signals ?? 0} (min {w.reviewThreshold ?? 60})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
