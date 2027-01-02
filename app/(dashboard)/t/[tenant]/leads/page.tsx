import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CreateCampaignForm, CreateLeadForm } from "@/components/leads/lead-forms";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-controls";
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
import type { LeadStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Leads",
};

const LEAD_STATUS_VARIANT: Record<
  LeadStatus,
  "neutral" | "info" | "success" | "warning" | "danger"
> = {
  new: "neutral",
  researching: "info",
  review: "warning",
  approved: "success",
  rejected: "danger",
  enrolled: "success",
  disqualified: "danger",
};

type Params = Promise<{ tenant: string }>;
type SearchParams = Promise<{ status?: string; campaign?: string }>;

export default async function LeadsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ tenant: slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();

  const statusFilter = sp.status ?? "";
  const campaignFilter = sp.campaign ?? "";

  let leadsQuery = supabase
    .from("leads")
    .select(
      "id, status, score, updated_at, companies ( id, name, normalized_domain, industry ), contacts ( full_name, title ), campaigns ( id, name )",
    )
    .eq("tenant_id", ctx.tenant.id)
    .order("score", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .limit(100);

  if (statusFilter) {
    leadsQuery = leadsQuery.eq("status", statusFilter as LeadStatus);
  }
  if (campaignFilter) {
    leadsQuery = leadsQuery.eq("campaign_id", campaignFilter);
  }

  const [{ data: leads }, { data: companies }, { data: campaigns }, { data: icps }] =
    await Promise.all([
      leadsQuery,
      supabase
        .from("companies")
        .select("id, name, normalized_domain")
        .eq("tenant_id", ctx.tenant.id)
        .order("name", { ascending: true })
        .limit(200),
      supabase
        .from("campaigns")
        .select("id, name, status")
        .eq("tenant_id", ctx.tenant.id)
        .neq("status", "archived")
        .order("name", { ascending: true }),
      supabase
        .from("icp_configs")
        .select("id, name, version")
        .eq("tenant_id", ctx.tenant.id)
        .order("name", { ascending: true })
        .order("version", { ascending: false }),
    ]);

  const canEdit = can(ctx.role, "records.edit");
  const canManageCampaigns = can(ctx.role, "campaigns.manage");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Leads &amp; Review</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tenant-scoped lead pipeline for {ctx.tenant.name}. Open any lead to inspect score
            breakdown, sourced evidence and activity timeline.
          </p>
        </div>
        <Badge variant="neutral">{leads?.length ?? 0} leads</Badge>
      </header>

      <Card>
        <CardContent className="py-4">
          <form method="get" className="flex flex-wrap items-center gap-3">
            <Select name="status" defaultValue={statusFilter} className="w-44" aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="new">New</option>
              <option value="researching">Researching</option>
              <option value="review">Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="enrolled">Enrolled</option>
              <option value="disqualified">Disqualified</option>
            </Select>
            <Select
              name="campaign"
              defaultValue={campaignFilter}
              className="w-56"
              aria-label="Filter by campaign"
            >
              <option value="">All campaigns</option>
              {(campaigns ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline">
              Filter
            </Button>
            {statusFilter || campaignFilter ? (
              <Link href={`/t/${slug}/leads`} className="text-xs font-medium text-slate-600 hover:underline">
                Clear
              </Link>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {!leads || leads.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No leads found. Create a lead below or import companies with &ldquo;Create leads&rdquo;
              enabled.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">Company</th>
                    <th className="px-4 py-3">Primary contact</th>
                    <th className="px-4 py-3">Campaign</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-5 py-3 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <Link
                          href={`/t/${slug}/leads/${lead.id}`}
                          className="font-medium text-slate-900 hover:text-blue-700"
                        >
                          {lead.companies?.name ?? "Unknown company"}
                        </Link>
                        <p className="font-mono text-xs text-slate-500">
                          {lead.companies?.normalized_domain ?? ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {lead.contacts ? (
                          <div>
                            <p>{lead.contacts.full_name}</p>
                            {lead.contacts.title ? (
                              <p className="text-xs text-slate-500">{lead.contacts.title}</p>
                            ) : null}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{lead.campaigns?.name ?? "—"}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {lead.score !== null ? `${lead.score}/100` : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={LEAD_STATUS_VARIANT[lead.status]}>{lead.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(lead.updated_at, ctx.tenant.timezone)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/t/${slug}/leads/${lead.id}`}
                          className="inline-flex items-center text-xs font-medium text-blue-600 hover:underline"
                        >
                          Open
                          <ArrowRight className="ml-1 h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {canEdit ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Create lead</CardTitle>
              <CardDescription>
                One lead per company per campaign inside {ctx.tenant.name}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CreateLeadForm
                slug={slug}
                companies={(companies ?? []).map((c) => ({
                  id: c.id,
                  name: c.name,
                  domain: c.normalized_domain,
                }))}
                campaigns={(campaigns ?? []).map((c) => ({ id: c.id, name: c.name }))}
              />
            </CardContent>
          </Card>

          {canManageCampaigns ? (
            <Card>
              <CardHeader>
                <CardTitle>Create campaign</CardTitle>
                <CardDescription>
                  Associate leads with a target ICP version (sequences connect in Phase 5).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CreateCampaignForm
                  slug={slug}
                  icpOptions={(icps ?? []).map((i) => ({
                    id: i.id,
                    label: `${i.name} (v${i.version})`,
                  }))}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
