import { ArrowLeft, Building2, Mail, Phone, User } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActivityTimeline, type TimelineActivity } from "@/components/leads/activity-timeline";
import { AddEvidenceForm } from "@/components/leads/add-evidence-form";
import { EvidenceList } from "@/components/leads/evidence-list";
import { AddActivityForm, LeadStatusForm } from "@/components/leads/lead-forms";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/surface";
import { formatLocation } from "@/lib/crm/normalize";
import { can } from "@/lib/permissions/roles";
import { getTenantContext } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import type { LeadStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Lead detail",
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

type Params = Promise<{ tenant: string; id: string }>;

export default async function LeadDetailPage({ params }: { params: Params }) {
  const { tenant: slug, id } = await params;
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();

  const { data: lead } = await supabase
    .from("leads")
    .select(
      "*, companies ( id, name, normalized_domain, website, industry, size_band, employee_count, location_json, summary ), contacts ( id, full_name, title, email, phone, linkedin_url, verification_status ), campaigns ( id, name )",
    )
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", id)
    .maybeSingle();

  if (!lead) notFound();

  const [{ data: leadEvidence }, { data: companyEvidence }, { data: rawActivities }] =
    await Promise.all([
      supabase
        .from("evidence")
        .select("id, claim, source_url, source_name, retrieved_at, confidence")
        .eq("tenant_id", ctx.tenant.id)
        .eq("entity_type", "lead")
        .eq("entity_id", lead.id)
        .order("retrieved_at", { ascending: false }),
      supabase
        .from("evidence")
        .select("id, claim, source_url, source_name, retrieved_at, confidence")
        .eq("tenant_id", ctx.tenant.id)
        .eq("entity_type", "company")
        .eq("entity_id", lead.company_id)
        .order("retrieved_at", { ascending: false }),
      supabase
        .from("activities")
        .select("id, type, occurred_at, summary, outcome, profiles ( email )")
        .eq("tenant_id", ctx.tenant.id)
        .eq("lead_id", lead.id)
        .order("occurred_at", { ascending: false })
        .limit(50),
    ]);

  const activities: TimelineActivity[] = (rawActivities ?? []).map((a) => ({
    id: a.id,
    type: a.type,
    occurred_at: a.occurred_at,
    summary: a.summary,
    outcome: a.outcome,
    actorEmail: a.profiles?.email ?? "system",
  }));

  const combinedEvidence = [...(leadEvidence ?? []), ...(companyEvidence ?? [])];
  const breakdown =
    lead.score_breakdown_json &&
    typeof lead.score_breakdown_json === "object" &&
    !Array.isArray(lead.score_breakdown_json)
      ? Object.entries(lead.score_breakdown_json)
      : [];

  const canEdit = can(ctx.role, "records.edit");
  const canReview = can(ctx.role, "leads.review");

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/t/${slug}/leads`}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to leads
        </Link>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              {lead.companies?.name ?? "Lead"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {lead.campaigns?.name ?? "No campaign"} · updated{" "}
              {formatDateTime(lead.updated_at, ctx.tenant.timezone)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={LEAD_STATUS_VARIANT[lead.status]}>{lead.status}</Badge>
            <Badge variant="info">
              Fit score: {lead.score !== null ? `${lead.score}/100` : "Unscored"}
            </Badge>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Company &amp; primary contact</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 sm:grid-cols-2 text-sm">
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                Company
              </p>
              {lead.companies ? (
                <>
                  <Link
                    href={`/t/${slug}/companies/${lead.companies.id}`}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    {lead.companies.name}
                  </Link>
                  <p className="font-mono text-xs text-slate-500">{lead.companies.normalized_domain}</p>
                  <p className="text-xs text-slate-600">
                    {[
                      lead.companies.industry,
                      lead.companies.size_band ? `${lead.companies.size_band} staff` : null,
                      formatLocation(lead.companies.location_json),
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Details pending research"}
                  </p>
                </>
              ) : (
                <p className="text-slate-500">Unknown</p>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                Primary contact
              </p>
              {lead.contacts ? (
                <>
                  <p className="font-semibold text-slate-900">{lead.contacts.full_name}</p>
                  {lead.contacts.title ? (
                    <p className="text-xs text-slate-600">{lead.contacts.title}</p>
                  ) : null}
                  {lead.contacts.email ? (
                    <p className="flex items-center gap-1 text-xs text-slate-600">
                      <Mail className="h-3 w-3" aria-hidden="true" />
                      {lead.contacts.email}
                    </p>
                  ) : null}
                  {lead.contacts.phone ? (
                    <p className="flex items-center gap-1 text-xs text-slate-600">
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      {lead.contacts.phone}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-slate-500">No primary contact assigned yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Score breakdown</CardTitle>
            <CardDescription>Weighted ICP match factors.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {breakdown.length === 0 ? (
              <p className="text-slate-500">No automated score breakdown recorded yet.</p>
            ) : (
              <dl className="space-y-1.5">
                {breakdown.map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between border-b border-slate-100 pb-1">
                    <dt className="capitalize text-slate-600">{key.replace(/_/g, " ")}</dt>
                    <dd className="font-semibold text-slate-900">{String(val)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {lead.review_reason ? (
              <div className="pt-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">Review note:</span>{" "}
                {lead.review_reason}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle>Stage &amp; review status</CardTitle>
            <CardDescription>
              Approving or rejecting leads requires manager, admin or owner role and writes an audit
              + timeline entry.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LeadStatusForm
              slug={slug}
              leadId={lead.id}
              currentStatus={lead.status}
              canReview={canReview}
            />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Evidence ({combinedEvidence.length})</CardTitle>
            <CardDescription>
              Combined sourced claims for this lead and company. Unknown means unknown.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <EvidenceList items={combinedEvidence} timeZone={ctx.tenant.timezone} />
            {canEdit ? (
              <AddEvidenceForm
                slug={slug}
                entityType="lead"
                entityId={lead.id}
                revalidateUrl={`/t/${slug}/leads/${lead.id}`}
              />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activity timeline ({activities.length})</CardTitle>
            <CardDescription>Chronological record of imports, reviews, status changes and notes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {canEdit ? <AddActivityForm slug={slug} leadId={lead.id} /> : null}
            <ActivityTimeline items={activities} timeZone={ctx.tenant.timezone} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
