/**
 * Domain, email and record normalization + non-destructive merge helpers
 * used across manual entry, CSV imports and (later) n8n research callbacks.
 */

const DOMAIN_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

/**
 * Extracts a canonical lowercase domain without protocol, path, port or leading "www.".
 * Returns null if the input cannot be parsed as a valid domain.
 */
export function normalizeDomain(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim().toLowerCase();
  if (!value) return null;

  // Allow passing an email address as fallback (only if it looks like one)
  if (value.includes("@") && !value.includes("://")) {
    const parts = value.split("@");
    value = parts[parts.length - 1] ?? "";
  }

  try {
    const withProto = value.includes("://") ? value : `https://${value}`;
    const parsed = new URL(withProto);
    let host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (host.startsWith("www.")) host = host.slice(4);
    if (!DOMAIN_PATTERN.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

export function normalizeWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return normalized;
}

export function deriveSizeBand(employees: number | null | undefined): string | null {
  if (employees === null || employees === undefined || Number.isNaN(employees) || employees < 0) {
    return null;
  }
  if (employees <= 10) return "1-10";
  if (employees <= 50) return "11-50";
  if (employees <= 200) return "51-200";
  if (employees <= 500) return "201-500";
  if (employees <= 1000) return "501-1000";
  return "1000+";
}

export type CompanyLocation = {
  city?: string | null;
  region?: string | null;
  country?: string | null;
};

export function formatLocation(loc: unknown): string {
  if (!loc || typeof loc !== "object") return "";
  const { city, region, country } = loc as CompanyLocation;
  return [city, region, country].filter((v): v is string => Boolean(v && v.trim())).join(", ");
}

export type CompanyMergeInput = {
  name?: string | null;
  website?: string | null;
  industry?: string | null;
  size_band?: string | null;
  employee_count?: number | null;
  location_json?: CompanyLocation | Record<string, unknown> | null;
};

/**
 * Merges incoming company fields into an existing record without clobbering
 * populated data with blanks/nulls.
 */
export function mergeCompanyFields(existing: CompanyMergeInput, incoming: CompanyMergeInput) {
  const existingLoc = (existing.location_json ?? {}) as CompanyLocation;
  const incomingLoc = (incoming.location_json ?? {}) as CompanyLocation;

  const mergedLocation: CompanyLocation = {
    city: incomingLoc.city?.trim() || existingLoc.city || null,
    region: incomingLoc.region?.trim() || existingLoc.region || null,
    country: incomingLoc.country?.trim() || existingLoc.country || null,
  };

  const employeeCount = incoming.employee_count ?? existing.employee_count ?? null;

  return {
    name: incoming.name?.trim() || existing.name || "",
    website: incoming.website ?? existing.website ?? null,
    industry: incoming.industry?.trim() || existing.industry || null,
    employee_count: employeeCount,
    size_band: incoming.size_band?.trim() || existing.size_band || deriveSizeBand(employeeCount),
    location_json: mergedLocation,
  };
}

export type ContactMergeInput = {
  full_name?: string | null;
  title?: string | null;
  phone?: string | null;
  linkedin_url?: string | null;
  source?: string | null;
};

/**
 * Merges incoming contact fields without erasing known details with blanks.
 */
export function mergeContactFields(existing: ContactMergeInput, incoming: ContactMergeInput) {
  return {
    full_name: incoming.full_name?.trim() || existing.full_name || "",
    title: incoming.title?.trim() || existing.title || null,
    phone: incoming.phone?.trim() || existing.phone || null,
    linkedin_url: incoming.linkedin_url ?? existing.linkedin_url ?? null,
    source: incoming.source?.trim() || existing.source || null,
  };
}
