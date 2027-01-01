"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-controls";
import { Alert, Badge } from "@/components/ui/surface";
import type { CsvCommitSummary, CsvDryRunSummary } from "@/lib/crm/import-companies";

const SAMPLE_CSV = `name,website,city,region,country,industry,employees,contact_name,contact_title,contact_email,contact_phone,contact_linkedin
BrightSmile Dental Group,https://brightsmile.example.com,New York,NY,USA,Dental Clinics,42,Dr. Priya Patel,Practice Manager,priya@brightsmile.example.com,+1-212-555-0140,https://linkedin.com/in/priya-patel
Harbor Orthodontics,harborortho.example.com,Boston,MA,USA,Orthodontics,18,Marcus Vance,Managing Partner,marcus@harborortho.example.com,,`;

type CampaignOption = { id: string; name: string };

export function CsvImportWizard({
  slug,
  campaigns,
}: {
  slug: string;
  campaigns: CampaignOption[];
}) {
  const router = useRouter();
  const [csvText, setCsvText] = useState("");
  const [createLeads, setCreateLeads] = useState(true);
  const [campaignId, setCampaignId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dryRun, setDryRun] = useState<CsvDryRunSummary | null>(null);
  const [commitResult, setCommitResult] = useState<CsvCommitSummary | null>(null);

  async function runImport(mode: "dry_run" | "commit") {
    setLoading(true);
    setError(null);
    if (mode === "dry_run") setCommitResult(null);

    try {
      const res = await fetch(`/api/t/${slug}/imports/companies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csv: csvText,
          mode,
          createLeads,
          campaignId: campaignId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Import request failed.");
      } else if (mode === "dry_run") {
        setDryRun(json as CsvDryRunSummary);
      } else {
        setCommitResult(json as CsvCommitSummary);
        setDryRun(null);
        router.refresh();
      }
    } catch {
      setError("Network error while running CSV import.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Alert variant="danger">{error}</Alert> : null}

      {commitResult ? (
        <Alert variant="success">
          Import committed: <strong>{commitResult.companiesCreated}</strong> companies created,{" "}
          <strong>{commitResult.companiesMerged}</strong> merged (deduplicated),{" "}
          <strong>{commitResult.contactsCreated}</strong> contacts created,{" "}
          <strong>{commitResult.contactsMerged}</strong> contacts merged,{" "}
          <strong>{commitResult.leadsCreated}</strong> leads created.
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="csv-upload">Upload .csv file or paste CSV rows below</Label>
        <div className="flex items-center gap-2">
          <input
            id="csv-upload"
            type="file"
            accept=".csv,text/csv"
            className="text-xs text-slate-600 file:mr-2 file:rounded file:border file:border-slate-300 file:bg-white file:px-2.5 file:py-1 file:text-xs file:font-medium"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              setCsvText(text);
              setDryRun(null);
              setCommitResult(null);
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCsvText(SAMPLE_CSV);
              setDryRun(null);
            }}
          >
            Load sample CSV
          </Button>
        </div>
      </div>

      <Textarea
        aria-label="CSV content"
        rows={6}
        className="font-mono text-xs"
        value={csvText}
        onChange={(e) => {
          setCsvText(e.target.value);
          setDryRun(null);
        }}
        placeholder="name,website,city,region,country,industry,employees,contact_name,contact_title,contact_email,contact_phone,contact_linkedin"
      />

      <div className="flex flex-wrap items-center gap-4">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={createLeads}
            onChange={(e) => setCreateLeads(e.target.checked)}
            className="rounded border-slate-300"
          />
          Create leads for imported companies
        </label>

        {createLeads && campaigns.length > 0 ? (
          <div className="flex items-center gap-2">
            <Label htmlFor="import-campaign" className="text-xs whitespace-nowrap">
              Campaign (optional):
            </Label>
            <Select
              id="import-campaign"
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              className="h-8 w-56 text-xs"
            >
              <option value="">No campaign</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          disabled={loading || !csvText.trim()}
          onClick={() => runImport("dry_run")}
        >
          {loading ? "Validating..." : "Validate CSV (dry run)"}
        </Button>

        {dryRun && dryRun.validCount > 0 ? (
          <Button disabled={loading} onClick={() => runImport("commit")}>
            {loading ? "Importing..." : `Commit ${dryRun.validCount} valid row(s)`}
          </Button>
        ) : null}
      </div>

      {dryRun ? (
        <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">{dryRun.totalRows} rows</Badge>
            <Badge variant="success">{dryRun.validCount} valid</Badge>
            {dryRun.errorCount > 0 ? <Badge variant="danger">{dryRun.errorCount} errors</Badge> : null}
            <Badge variant="neutral">
              Companies: +{dryRun.companiesToCreate} new / {dryRun.companiesToMerge} merge
            </Badge>
            <Badge variant="neutral">
              Contacts: +{dryRun.contactsToCreate} new / {dryRun.contactsToMerge} merge
            </Badge>
          </div>

          {dryRun.errors.length > 0 ? (
            <div className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <p className="font-semibold">Row validation errors (these rows will be skipped):</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {dryRun.errors.slice(0, 10).map((err) => (
                  <li key={err.rowNumber}>
                    Row {err.rowNumber}: {err.messages.join("; ")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {dryRun.previewRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="pb-1.5 pr-3">Row</th>
                    <th className="pb-1.5 pr-3">Company</th>
                    <th className="pb-1.5 pr-3">Domain</th>
                    <th className="pb-1.5 pr-3">Company action</th>
                    <th className="pb-1.5 pr-3">Contact</th>
                    <th className="pb-1.5">Contact action</th>
                  </tr>
                </thead>
                <tbody>
                  {dryRun.previewRows.map((row) => (
                    <tr key={row.rowNumber} className="border-t border-slate-200">
                      <td className="py-1.5 pr-3 text-slate-500">{row.rowNumber}</td>
                      <td className="py-1.5 pr-3 font-medium text-slate-900">{row.companyName}</td>
                      <td className="py-1.5 pr-3 font-mono text-slate-600">{row.normalizedDomain}</td>
                      <td className="py-1.5 pr-3">
                        <Badge variant={row.companyAction === "create" ? "success" : "warning"}>
                          {row.companyAction}
                        </Badge>
                      </td>
                      <td className="py-1.5 pr-3 text-slate-700">
                        {row.contactName ? `${row.contactName}${row.contactEmail ? ` (${row.contactEmail})` : ""}` : "—"}
                      </td>
                      <td className="py-1.5">
                        <Badge variant="neutral">{row.contactAction}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
