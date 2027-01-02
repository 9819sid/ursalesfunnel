import { ArrowRight, Globe, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CompanyForm } from "@/components/customers/company-form";
import { CsvImportWizard } from "@/components/customers/csv-import-wizard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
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
  title: "Companies",
};

type Params = Promise<{ tenant: string }>;
type SearchParams = Promise<{ q?: string; industry?: string }>;

export default async function CompaniesPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const [{ tenant: slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await getTenantContext(slug);
  const supabase = await createClient();
  const canEdit = can(ctx.role, "records.edit");

  const query = (sp.q ?? "").trim();
  const industryFilter = (sp.industry ?? "").trim();

  let dbQuery = supabase
    .from("companies")
    .select(
      "id, name, normalized_domain, website, industry, size_band, employee_count, location_json, contacts ( id )",
    )
    .eq("tenant_id", ctx.tenant.id)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (query) {
    const safeQ = query.replace(/[,%()]/g, "");
    dbQuery = dbQuery.or(`name.ilike.%${safeQ}%,normalized_domain.ilike.%${safeQ}%`);
  }
  if (industryFilter) {
    dbQuery = dbQuery.ilike("industry", `%${industryFilter}%`);
  }

  const [{ data: companies }, { data: campaigns }] = await Promise.all([
    dbQuery,
    supabase
      .from("campaigns")
      .select("id, name")
      .eq("tenant_id", ctx.tenant.id)
      .neq("status", "archived")
      .order("name", { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Companies &amp; Contacts</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tenant-scoped company directory for {ctx.tenant.name}. Deduplicated automatically by
            normalized domain.
          </p>
        </div>
        <Badge variant="neutral">{companies?.length ?? 0} shown</Badge>
      </header>

      <Card>
        <CardContent className="py-4">
          <form method="get" className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search company name or domain..."
                className="pl-8"
              />
            </div>
            <Input
              name="industry"
              defaultValue={industryFilter}
              placeholder="Filter industry..."
              className="w-48"
            />
            <Button type="submit" variant="outline">
              Filter
            </Button>
            {query || industryFilter ? (
              <Link
                href={`/t/${slug}/companies`}
                className="text-xs font-medium text-slate-600 hover:underline"
              >
                Clear
              </Link>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {!companies || companies.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              No companies match your filter. Add a company or import a CSV below.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">Company</th>
                    <th className="px-4 py-3">Industry</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3">Contacts</th>
                    <th className="px-5 py-3 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {companies.map((c) => {
                    const loc = formatLocation(c.location_json);
                    const contactCount = Array.isArray(c.contacts) ? c.contacts.length : 0;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3">
                          <Link
                            href={`/t/${slug}/companies/${c.id}`}
                            className="font-medium text-slate-900 hover:text-blue-700"
                          >
                            {c.name}
                          </Link>
                          <p className="flex items-center gap-1 font-mono text-xs text-slate-500">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            {c.normalized_domain}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{c.industry ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-600">{loc || "—"}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {c.employee_count !== null
                            ? `${c.employee_count} (${c.size_band ?? ""})`
                            : c.size_band ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="neutral">{contactCount}</Badge>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Link
                            href={`/t/${slug}/companies/${c.id}`}
                            className="inline-flex items-center text-xs font-medium text-blue-600 hover:underline"
                          >
                            View
                            <ArrowRight className="ml-1 h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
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
              <CardTitle>Add or merge a company</CardTitle>
              <CardDescription>
                If the normalized domain already exists in this workspace, non-empty fields merge
                into the existing record.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CompanyForm slug={slug} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>CSV import (dry-run &amp; deduplication)</CardTitle>
              <CardDescription>
                Validate rows first, preview creates vs merges, then commit into {ctx.tenant.name}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CsvImportWizard slug={slug} campaigns={campaigns ?? []} />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
