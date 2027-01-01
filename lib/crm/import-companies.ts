import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { parseAndValidateCompaniesCsv, type CsvValidationResult } from "@/lib/crm/csv";
import { mergeCompanyFields, mergeContactFields } from "@/lib/crm/normalize";
import type { Database } from "@/types/database";

export type CsvDryRunSummary = {
  mode: "dry_run";
  totalRows: number;
  validCount: number;
  errorCount: number;
  errors: CsvValidationResult["errors"];
  inFileDuplicateDomains: string[];
  inFileDuplicateEmails: string[];
  companiesToCreate: number;
  companiesToMerge: number;
  contactsToCreate: number;
  contactsToMerge: number;
  previewRows: {
    rowNumber: number;
    companyName: string;
    normalizedDomain: string;
    industry: string | null;
    contactName: string | null;
    contactEmail: string | null;
    companyAction: "create" | "merge";
    contactAction: "create" | "merge" | "none";
  }[];
};

export type CsvCommitSummary = {
  mode: "commit";
  totalRows: number;
  errorCount: number;
  errors: CsvValidationResult["errors"];
  companiesCreated: number;
  companiesMerged: number;
  contactsCreated: number;
  contactsMerged: number;
  leadsCreated: number;
};

export async function runCompaniesCsvImport(opts: {
  supabase: SupabaseClient<Database>;
  tenantId: string;
  actorId: string;
  csvText: string;
  mode: "dry_run" | "commit";
  createLeads: boolean;
  campaignId: string | null;
}): Promise<CsvDryRunSummary | CsvCommitSummary> {
  const { supabase, tenantId, actorId, csvText, mode, createLeads, campaignId } = opts;
  const parsed = parseAndValidateCompaniesCsv(csvText);

  const uniqueDomains = [...new Set(parsed.validRows.map((r) => r.normalizedDomain))];
  const uniqueEmails = [
    ...new Set(
      parsed.validRows
        .map((r) => r.contact?.email)
        .filter((e): e is string => Boolean(e)),
    ),
  ];

  // Fetch existing companies & contacts for this tenant only.
  const existingCompaniesByDomain = new Map<
    string,
    Database["public"]["Tables"]["companies"]["Row"]
  >();
  if (uniqueDomains.length > 0) {
    const { data: existingCompanies } = await supabase
      .from("companies")
      .select("*")
      .eq("tenant_id", tenantId)
      .in("normalized_domain", uniqueDomains);
    for (const c of existingCompanies ?? []) {
      existingCompaniesByDomain.set(c.normalized_domain, c);
    }
  }

  const existingContactsByEmail = new Map<
    string,
    Database["public"]["Tables"]["contacts"]["Row"]
  >();
  if (uniqueEmails.length > 0) {
    const { data: existingContacts } = await supabase
      .from("contacts")
      .select("*")
      .eq("tenant_id", tenantId)
      .in("email_normalized", uniqueEmails);
    for (const c of existingContacts ?? []) {
      if (c.email_normalized) existingContactsByEmail.set(c.email_normalized, c);
    }
  }

  if (mode === "dry_run") {
    const seenNewDomains = new Set<string>();
    const seenNewEmails = new Set<string>();
    let companiesToCreate = 0;
    let companiesToMerge = 0;
    let contactsToCreate = 0;
    let contactsToMerge = 0;

    const previewRows = parsed.validRows.slice(0, 25).map((row) => {
      const domainExists =
        existingCompaniesByDomain.has(row.normalizedDomain) ||
        seenNewDomains.has(row.normalizedDomain);
      const companyAction: "create" | "merge" = domainExists ? "merge" : "create";

      let contactAction: "create" | "merge" | "none" = "none";
      if (row.contact) {
        if (
          row.contact.email &&
          (existingContactsByEmail.has(row.contact.email) || seenNewEmails.has(row.contact.email))
        ) {
          contactAction = "merge";
        } else {
          contactAction = "create";
        }
      }

      return {
        rowNumber: row.rowNumber,
        companyName: row.companyName,
        normalizedDomain: row.normalizedDomain,
        industry: row.industry,
        contactName: row.contact?.fullName ?? null,
        contactEmail: row.contact?.email ?? null,
        companyAction,
        contactAction,
      };
    });

    for (const row of parsed.validRows) {
      if (existingCompaniesByDomain.has(row.normalizedDomain) || seenNewDomains.has(row.normalizedDomain)) {
        companiesToMerge += 1;
      } else {
        seenNewDomains.add(row.normalizedDomain);
        companiesToCreate += 1;
      }

      if (row.contact) {
        if (
          row.contact.email &&
          (existingContactsByEmail.has(row.contact.email) || seenNewEmails.has(row.contact.email))
        ) {
          contactsToMerge += 1;
        } else {
          if (row.contact.email) seenNewEmails.add(row.contact.email);
          contactsToCreate += 1;
        }
      }
    }

    return {
      mode: "dry_run",
      totalRows: parsed.totalRows,
      validCount: parsed.validRows.length,
      errorCount: parsed.errors.length,
      errors: parsed.errors,
      inFileDuplicateDomains: parsed.inFileDuplicateDomains,
      inFileDuplicateEmails: parsed.inFileDuplicateEmails,
      companiesToCreate,
      companiesToMerge,
      contactsToCreate,
      contactsToMerge,
      previewRows,
    };
  }

  // Commit mode: deduplicated upserts
  let companiesCreated = 0;
  let companiesMerged = 0;
  let contactsCreated = 0;
  let contactsMerged = 0;
  let leadsCreated = 0;

  for (const row of parsed.validRows) {
    const existingCompany = existingCompaniesByDomain.get(row.normalizedDomain);
    let companyId: string;

    if (existingCompany) {
      const merged = mergeCompanyFields(
        {
          name: existingCompany.name,
          website: existingCompany.website,
          industry: existingCompany.industry,
          size_band: existingCompany.size_band,
          employee_count: existingCompany.employee_count,
          location_json: (existingCompany.location_json ?? {}) as Record<string, unknown>,
        },
        {
          name: row.companyName,
          website: row.website,
          industry: row.industry,
          size_band: row.sizeBand,
          employee_count: row.employeeCount,
          location_json: row.location,
        },
      );
      const { data: updated, error } = await supabase
        .from("companies")
        .update({
          name: merged.name,
          website: merged.website,
          industry: merged.industry,
          size_band: merged.size_band,
          employee_count: merged.employee_count,
          location_json: merged.location_json,
        })
        .eq("id", existingCompany.id)
        .eq("tenant_id", tenantId)
        .select("*")
        .single();
      if (error || !updated) throw error ?? new Error("Failed to merge company");
      existingCompaniesByDomain.set(row.normalizedDomain, updated);
      companyId = updated.id;
      companiesMerged += 1;
    } else {
      const { data: inserted, error } = await supabase
        .from("companies")
        .insert({
          tenant_id: tenantId,
          normalized_domain: row.normalizedDomain,
          name: row.companyName,
          website: row.website,
          location_json: row.location,
          industry: row.industry,
          employee_count: row.employeeCount,
          size_band: row.sizeBand,
          created_by: actorId,
        })
        .select("*")
        .single();
      if (error || !inserted) throw error ?? new Error("Failed to insert company");
      existingCompaniesByDomain.set(row.normalizedDomain, inserted);
      companyId = inserted.id;
      companiesCreated += 1;
    }

    let primaryContactId: string | null = null;
    if (row.contact) {
      const existingContact = row.contact.email
        ? existingContactsByEmail.get(row.contact.email)
        : undefined;

      if (existingContact) {
        const merged = mergeContactFields(existingContact, {
          full_name: row.contact.fullName,
          title: row.contact.title,
          phone: row.contact.phone,
          linkedin_url: row.contact.linkedinUrl,
          source: "csv_import",
        });
        const { data: updatedContact, error } = await supabase
          .from("contacts")
          .update(merged)
          .eq("id", existingContact.id)
          .eq("tenant_id", tenantId)
          .select("*")
          .single();
        if (error || !updatedContact) throw error ?? new Error("Failed to merge contact");
        if (updatedContact.email_normalized) {
          existingContactsByEmail.set(updatedContact.email_normalized, updatedContact);
        }
        primaryContactId = updatedContact.id;
        contactsMerged += 1;
      } else {
        const { data: insertedContact, error } = await supabase
          .from("contacts")
          .insert({
            tenant_id: tenantId,
            company_id: companyId,
            full_name: row.contact.fullName,
            title: row.contact.title,
            email: row.contact.email,
            phone: row.contact.phone,
            linkedin_url: row.contact.linkedinUrl,
            verification_status: "unverified",
            source: "csv_import",
          })
          .select("*")
          .single();
        if (error || !insertedContact) throw error ?? new Error("Failed to insert contact");
        if (insertedContact.email_normalized) {
          existingContactsByEmail.set(insertedContact.email_normalized, insertedContact);
        }
        primaryContactId = insertedContact.id;
        contactsCreated += 1;
      }
    }

    if (createLeads) {
      // Check if a lead already exists for (tenant_id, campaign_id, company_id)
      const leadQuery = supabase
        .from("leads")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("company_id", companyId);
      const { data: existingLead } = campaignId
        ? await leadQuery.eq("campaign_id", campaignId).maybeSingle()
        : await leadQuery.is("campaign_id", null).maybeSingle();

      if (!existingLead) {
        const { data: insertedLead } = await supabase
          .from("leads")
          .insert({
            tenant_id: tenantId,
            company_id: companyId,
            primary_contact_id: primaryContactId,
            campaign_id: campaignId,
            status: "new",
            owner_id: actorId,
          })
          .select("id")
          .single();

        if (insertedLead) {
          leadsCreated += 1;
          await supabase.from("activities").insert({
            tenant_id: tenantId,
            lead_id: insertedLead.id,
            type: "import",
            actor_id: actorId,
            summary: `Imported ${row.companyName} (${row.normalizedDomain}) via CSV.`,
            metadata_json: { row_number: row.rowNumber },
          });
        }
      }
    }
  }

  return {
    mode: "commit",
    totalRows: parsed.totalRows,
    errorCount: parsed.errors.length,
    errors: parsed.errors,
    companiesCreated,
    companiesMerged,
    contactsCreated,
    contactsMerged,
    leadsCreated,
  };
}
