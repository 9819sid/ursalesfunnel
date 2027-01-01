"use server";

import { revalidatePath } from "next/cache";

import { type ActionState, dbErrorMessage, validationError } from "@/lib/actions";
import {
  deriveSizeBand,
  mergeCompanyFields,
  mergeContactFields,
  normalizeDomain,
  normalizeEmail,
  normalizeWebsite,
} from "@/lib/crm/normalize";
import { ForbiddenError, requireTenantCapability } from "@/lib/permissions/tenant";
import { createClient } from "@/lib/supabase/server";
import {
  companyInputSchema,
  contactInputSchema,
  evidenceInputSchema,
} from "@/lib/validation/crm";

export async function upsertCompanyAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "records.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Your role cannot create or edit company records." };
    }
    throw err;
  }

  const parsed = companyInputSchema.safeParse({
    name: formData.get("name"),
    websiteOrDomain: formData.get("websiteOrDomain"),
    industry: formData.get("industry") ?? "",
    sizeBand: formData.get("sizeBand") ?? "",
    employeeCount: formData.get("employeeCount"),
    city: formData.get("city") ?? "",
    region: formData.get("region") ?? "",
    country: formData.get("country") ?? "",
    summary: formData.get("summary") ?? "",
  });

  if (!parsed.success) return validationError(parsed.error);

  const normalizedDomain = normalizeDomain(parsed.data.websiteOrDomain);
  if (!normalizedDomain) {
    return { ok: false, message: "Could not parse a valid domain." };
  }
  const website = normalizeWebsite(parsed.data.websiteOrDomain) ?? `https://${normalizedDomain}`;
  const incomingLocation = {
    city: parsed.data.city,
    region: parsed.data.region,
    country: parsed.data.country,
  };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("companies")
    .select("*")
    .eq("tenant_id", ctx.tenant.id)
    .eq("normalized_domain", normalizedDomain)
    .maybeSingle();

  if (existing) {
    const merged = mergeCompanyFields(
      {
        name: existing.name,
        website: existing.website,
        industry: existing.industry,
        size_band: existing.size_band,
        employee_count: existing.employee_count,
        location_json: (existing.location_json ?? {}) as Record<string, unknown>,
      },
      {
        name: parsed.data.name,
        website,
        industry: parsed.data.industry,
        size_band: parsed.data.sizeBand ?? deriveSizeBand(parsed.data.employeeCount),
        employee_count: parsed.data.employeeCount,
        location_json: incomingLocation,
      },
    );

    const { error } = await supabase
      .from("companies")
      .update({
        ...merged,
        summary: parsed.data.summary ?? existing.summary,
      })
      .eq("id", existing.id)
      .eq("tenant_id", ctx.tenant.id);

    if (error) return { ok: false, message: dbErrorMessage(error) };

    revalidatePath(`/t/${slug}/companies`);
    revalidatePath(`/t/${slug}/companies/${existing.id}`);
    return {
      ok: true,
      message: `Domain "${normalizedDomain}" already existed — merged updates into existing company.`,
      data: { companyId: existing.id },
    };
  }

  const { data: created, error } = await supabase
    .from("companies")
    .insert({
      tenant_id: ctx.tenant.id,
      normalized_domain: normalizedDomain,
      name: parsed.data.name,
      website,
      industry: parsed.data.industry,
      employee_count: parsed.data.employeeCount,
      size_band: parsed.data.sizeBand ?? deriveSizeBand(parsed.data.employeeCount),
      location_json: incomingLocation,
      summary: parsed.data.summary,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !created) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}/companies`);
  return {
    ok: true,
    message: `Added ${parsed.data.name} (${normalizedDomain}).`,
    data: { companyId: created.id },
  };
}

export async function upsertContactAction(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "records.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Your role cannot create or edit contacts." };
    }
    throw err;
  }

  const parsed = contactInputSchema.safeParse({
    companyId: formData.get("companyId"),
    fullName: formData.get("fullName"),
    title: formData.get("title") ?? "",
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
    linkedinUrl: formData.get("linkedinUrl") ?? "",
    verificationStatus: formData.get("verificationStatus") ?? "unverified",
    source: formData.get("source") ?? "manual",
  });

  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const normalizedEmail = normalizeEmail(parsed.data.email);

  if (normalizedEmail) {
    const { data: existing } = await supabase
      .from("contacts")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .eq("email_normalized", normalizedEmail)
      .maybeSingle();

    if (existing) {
      const merged = mergeContactFields(existing, {
        full_name: parsed.data.fullName,
        title: parsed.data.title,
        phone: parsed.data.phone,
        linkedin_url: parsed.data.linkedinUrl,
        source: parsed.data.source,
      });

      const { error } = await supabase
        .from("contacts")
        .update({
          ...merged,
          verification_status: parsed.data.verificationStatus,
        })
        .eq("id", existing.id)
        .eq("tenant_id", ctx.tenant.id);

      if (error) return { ok: false, message: dbErrorMessage(error) };

      revalidatePath(`/t/${slug}/companies/${parsed.data.companyId}`);
      return {
        ok: true,
        message: `Contact with email "${normalizedEmail}" already existed — merged updates.`,
      };
    }
  }

  const { error } = await supabase.from("contacts").insert({
    tenant_id: ctx.tenant.id,
    company_id: parsed.data.companyId,
    full_name: parsed.data.fullName,
    title: parsed.data.title,
    email: normalizedEmail,
    phone: parsed.data.phone,
    linkedin_url: parsed.data.linkedinUrl,
    verification_status: parsed.data.verificationStatus,
    source: parsed.data.source,
  });

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(`/t/${slug}/companies/${parsed.data.companyId}`);
  return { ok: true, message: `Added contact ${parsed.data.fullName}.` };
}

export async function addEvidenceAction(
  slug: string,
  revalidateUrl: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let ctx;
  try {
    ctx = await requireTenantCapability(slug, "records.edit");
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return { ok: false, message: "Your role cannot record evidence." };
    }
    throw err;
  }

  const parsed = evidenceInputSchema.safeParse({
    entityType: formData.get("entityType"),
    entityId: formData.get("entityId"),
    claim: formData.get("claim"),
    sourceUrl: formData.get("sourceUrl"),
    sourceName: formData.get("sourceName"),
    confidence: formData.get("confidence"),
  });

  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("evidence").insert({
    tenant_id: ctx.tenant.id,
    entity_type: parsed.data.entityType,
    entity_id: parsed.data.entityId,
    claim: parsed.data.claim,
    source_url: parsed.data.sourceUrl,
    source_name: parsed.data.sourceName,
    confidence: parsed.data.confidence,
    created_by: ctx.userId,
  });

  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(revalidateUrl);
  return { ok: true, message: "Evidence recorded with source provenance." };
}
