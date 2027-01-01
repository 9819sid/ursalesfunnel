import { ArrowLeft, ExternalLink, Globe, Mail, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ContactForm } from "@/components/customers/contact-form";
import { AddEvidenceForm } from "@/components/leads/add-evidence-form";
import { EvidenceList } from "@/components/leads/evidence-list";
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

export const metadata: Metadata = {
  title: "Company profile",
};

type Params = Promise<{ tenant: string; id: string }>;

const VERIFICATION_VARIANT = {
  verified: "success",
  unverified: "neutral",
  invalid: "danger",
  unknown: "warning",
} as const;

export default async function CompanyDetailPage({ params }: { params: Params }) {
  const { tenant: slug, id } = await params;
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();
  const canEdit = can(ctx.role, "records.edit");

  const { data: company } = await supabase
    .from("companies")
    .select("*")
    .eq("tenant_id", ctx.tenant.id)
    .eq("id", id)
    .maybeSingle();

  if (!company) notFound();

  const [{ data: contacts }, { data: evidence }, { data: leads }] = await Promise.all([
    supabase
      .from("contacts")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .eq("company_id", company.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("evidence")
      .select("id, claim, source_url, source_name, retrieved_at, confidence")
      .eq("tenant_id", ctx.tenant.id)
      .eq("entity_type", "company")
      .eq("entity_id", company.id)
      .order("retrieved_at", { ascending: false }),
    supabase
      .from("leads")
      .select("id, status, score, campaigns ( name )")
      .eq("tenant_id", ctx.tenant.id)
      .eq("company_id", company.id)
      .order("created_at", { ascending: false }),
  ]);

  const location = formatLocation(company.location_json);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/t/${slug}/companies`}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to companies
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{company.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono text-xs">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                {company.normalized_domain}
              </span>
              {company.website ? (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                >
                  Visit website
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {company.industry ? <Badge variant="info">{company.industry}</Badge> : null}
            {company.size_band ? <Badge variant="neutral">{company.size_band} staff</Badge> : null}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Company profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <dl className="grid gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Location</dt>
                <dd className="font-medium text-slate-900">{location || "Unknown"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Industry</dt>
                <dd className="font-medium text-slate-900">{company.industry ?? "Unknown"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Employees</dt>
                <dd className="font-medium text-slate-900">
                  {company.employee_count ?? "Unknown"}
                </dd>
              </div>
            </dl>
            {company.summary ? (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500">Summary</p>
                <p className="mt-1 text-slate-700">{company.summary}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Linked leads ({leads?.length ?? 0})</CardTitle>
            <CardDescription>Pipeline records for this company.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {!leads || leads.length === 0 ? (
              <p className="text-sm text-slate-500">
                No leads yet.{" "}
                <Link href={`/t/${slug}/leads`} className="font-medium text-blue-600 hover:underline">
                  Create one in Leads
                </Link>
                .
              </p>
            ) : (
              leads.map((lead) => (
                <Link
                  key={lead.id}
                  href={`/t/${slug}/leads/${lead.id}`}
                  className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm hover:border-blue-400"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {lead.campaigns?.name ?? "Unassigned campaign"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Score: {lead.score !== null ? `${lead.score}/100` : "Unscored"}
                    </p>
                  </div>
                  <Badge variant="info">{lead.status}</Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Contacts ({contacts?.length ?? 0})</CardTitle>
          <CardDescription>
            Deduplicated per tenant by email address. Verification status stays explicit.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!contacts || contacts.length === 0 ? (
            <p className="text-sm text-slate-500">No contacts recorded for this company yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {contacts.map((ct) => (
                <div key={ct.id} className="flex flex-wrap items-start justify-between gap-3 p-3.5 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">
                      {ct.full_name}
                      {ct.title ? <span className="font-normal text-slate-500"> · {ct.title}</span> : null}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {ct.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          {ct.email}
                        </span>
                      ) : null}
                      {ct.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          {ct.phone}
                        </span>
                      ) : null}
                      {ct.linkedin_url ? (
                        <a
                          href={ct.linkedin_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          LinkedIn
                        </a>
                      ) : null}
                      {ct.source ? <span>Source: {ct.source}</span> : null}
                    </div>
                  </div>
                  <Badge variant={VERIFICATION_VARIANT[ct.verification_status]}>
                    {ct.verification_status}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          {canEdit ? (
            <div className="border-t border-slate-200 pt-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Add or merge contact</h3>
              <ContactForm slug={slug} companyId={company.id} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Research evidence ({evidence?.length ?? 0})</CardTitle>
          <CardDescription>
            Every claim carries a source URL, source name, retrieval timestamp and confidence.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <EvidenceList items={evidence ?? []} timeZone={ctx.tenant.timezone} />
          {canEdit ? (
            <AddEvidenceForm
              slug={slug}
              entityType="company"
              entityId={company.id}
              revalidateUrl={`/t/${slug}/companies/${company.id}`}
            />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
