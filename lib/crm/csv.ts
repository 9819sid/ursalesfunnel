import {
  deriveSizeBand,
  normalizeDomain,
  normalizeEmail,
  normalizeWebsite,
  type CompanyLocation,
} from "@/lib/crm/normalize";

export type CsvImportRow = {
  rowNumber: number;
  companyName: string;
  normalizedDomain: string;
  website: string | null;
  location: CompanyLocation;
  industry: string | null;
  employeeCount: number | null;
  sizeBand: string | null;
  contact: {
    fullName: string;
    title: string | null;
    email: string | null;
    phone: string | null;
    linkedinUrl: string | null;
  } | null;
};

export type CsvRowError = {
  rowNumber: number;
  messages: string[];
};

export type CsvValidationResult = {
  headers: string[];
  totalRows: number;
  validRows: CsvImportRow[];
  errors: CsvRowError[];
  inFileDuplicateDomains: string[];
  inFileDuplicateEmails: string[];
};

const HEADER_ALIASES: Record<string, string> = {
  name: "name",
  company: "name",
  company_name: "name",
  organization: "name",
  website: "website",
  url: "website",
  company_website: "website",
  domain: "domain",
  company_domain: "domain",
  city: "city",
  region: "region",
  state: "region",
  province: "region",
  country: "country",
  industry: "industry",
  employees: "employees",
  employee_count: "employees",
  headcount: "employees",
  size: "size_band",
  size_band: "size_band",
  contact_name: "contact_name",
  contact: "contact_name",
  full_name: "contact_name",
  contact_title: "contact_title",
  title: "contact_title",
  job_title: "contact_title",
  contact_email: "contact_email",
  email: "contact_email",
  contact_phone: "contact_phone",
  phone: "contact_phone",
  contact_linkedin: "contact_linkedin",
  linkedin: "contact_linkedin",
  linkedin_url: "contact_linkedin",
};

/**
 * RFC-4180 compliant CSV parser (handles quoted commas, escaped quotes and CRLF).
 */
export function parseCsvMatrix(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);

  return rows;
}

function canonicalHeader(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return HEADER_ALIASES[key] ?? key;
}

export const MAX_CSV_ROWS = 500;

export function parseAndValidateCompaniesCsv(csvText: string): CsvValidationResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) {
    return {
      headers: [],
      totalRows: 0,
      validRows: [],
      errors: [{ rowNumber: 1, messages: ["CSV is empty. Include a header row and at least one data row."] }],
      inFileDuplicateDomains: [],
      inFileDuplicateEmails: [],
    };
  }

  const rawHeaders = matrix[0]!;
  const headers = rawHeaders.map(canonicalHeader);
  const dataRows = matrix.slice(1);

  if (dataRows.length === 0) {
    return {
      headers,
      totalRows: 0,
      validRows: [],
      errors: [{ rowNumber: 2, messages: ["No data rows found below the header."] }],
      inFileDuplicateDomains: [],
      inFileDuplicateEmails: [],
    };
  }

  if (dataRows.length > MAX_CSV_ROWS) {
    return {
      headers,
      totalRows: dataRows.length,
      validRows: [],
      errors: [
        {
          rowNumber: 1,
          messages: [`CSV contains ${dataRows.length} rows; maximum per import is ${MAX_CSV_ROWS}.`],
        },
      ],
      inFileDuplicateDomains: [],
      inFileDuplicateEmails: [],
    };
  }

  const validRows: CsvImportRow[] = [];
  const errors: CsvRowError[] = [];
  const seenDomains = new Set<string>();
  const duplicateDomains = new Set<string>();
  const seenEmails = new Set<string>();
  const duplicateEmails = new Set<string>();

  for (let i = 0; i < dataRows.length; i += 1) {
    const rowNumber = i + 2;
    const cells = dataRows[i]!;
    const record: Record<string, string> = {};
    for (let col = 0; col < headers.length; col += 1) {
      const h = headers[col];
      if (h) record[h] = (cells[col] ?? "").trim();
    }

    const rowErrors: string[] = [];
    const companyName = record.name ?? "";
    if (!companyName) rowErrors.push("Missing company name");

    const rawWebsite = record.website ?? "";
    const rawDomain = record.domain ?? "";
    const normalizedDomain = normalizeDomain(rawDomain || rawWebsite);
    if (!normalizedDomain) {
      rowErrors.push("Valid website or domain is required for deduplication");
    }

    const website = rawWebsite
      ? normalizeWebsite(rawWebsite)
      : normalizedDomain
        ? `https://${normalizedDomain}`
        : null;
    if (rawWebsite && !website) {
      rowErrors.push("Website must be a valid http(s) URL");
    }

    let employeeCount: number | null = null;
    if (record.employees) {
      const cleaned = record.employees.replace(/,/g, "");
      if (!/^\d+$/.test(cleaned)) {
        rowErrors.push("Employees must be a whole number");
      } else {
        employeeCount = Number.parseInt(cleaned, 10);
      }
    }

    const contactName = record.contact_name ?? "";
    const rawEmail = record.contact_email ?? "";
    const contactEmail = rawEmail ? normalizeEmail(rawEmail) : null;
    if (rawEmail && !contactEmail) {
      rowErrors.push(`Invalid contact email "${rawEmail}"`);
    }

    const rawLinkedin = record.contact_linkedin ?? "";
    const contactLinkedin = rawLinkedin ? normalizeWebsite(rawLinkedin) : null;
    if (rawLinkedin && !contactLinkedin) {
      rowErrors.push("LinkedIn URL must be a valid http(s) URL");
    }

    const hasAnyContactData = Boolean(
      contactName || contactEmail || record.contact_title || record.contact_phone || contactLinkedin,
    );
    if (hasAnyContactData && !contactName) {
      rowErrors.push("Contact name is required when contact fields are supplied");
    }

    if (rowErrors.length > 0) {
      errors.push({ rowNumber, messages: rowErrors });
      continue;
    }

    if (seenDomains.has(normalizedDomain!)) {
      duplicateDomains.add(normalizedDomain!);
    } else {
      seenDomains.add(normalizedDomain!);
    }

    if (contactEmail) {
      if (seenEmails.has(contactEmail)) duplicateEmails.add(contactEmail);
      else seenEmails.add(contactEmail);
    }

    validRows.push({
      rowNumber,
      companyName,
      normalizedDomain: normalizedDomain!,
      website,
      location: {
        city: record.city || null,
        region: record.region || null,
        country: record.country || null,
      },
      industry: record.industry || null,
      employeeCount,
      sizeBand: record.size_band || deriveSizeBand(employeeCount),
      contact: hasAnyContactData
        ? {
            fullName: contactName,
            title: record.contact_title || null,
            email: contactEmail,
            phone: record.contact_phone || null,
            linkedinUrl: contactLinkedin,
          }
        : null,
    });
  }

  return {
    headers,
    totalRows: dataRows.length,
    validRows,
    errors,
    inFileDuplicateDomains: [...duplicateDomains],
    inFileDuplicateEmails: [...duplicateEmails],
  };
}
