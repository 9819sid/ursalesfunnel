import { describe, expect, it } from "vitest";

import { parseAndValidateCompaniesCsv, parseCsvMatrix } from "@/lib/crm/csv";

describe("CSV parser and company/contact import validator", () => {
  it("parses quoted commas, escaped quotes and CRLF line endings", () => {
    const matrix = parseCsvMatrix(
      'name,website,city\r\n"Acme, ""Best"" Dental",https://acme.com,"New York"\r\n',
    );
    expect(matrix).toEqual([
      ["name", "website", "city"],
      ['Acme, "Best" Dental', "https://acme.com", "New York"],
    ]);
  });

  it("validates valid rows, flags bad rows and detects in-file duplicate domains/emails", () => {
    const csv = [
      "Company Name,Domain,City,Employees,Contact Name,Email",
      "BrightSmile,www.brightsmile.example.com,New York,42,Priya Patel,PRIYA@brightsmile.example.com",
      "BrightSmile Duplicate,https://brightsmile.example.com/about,New York,45,Priya Patel,priya@brightsmile.example.com",
      "Bad Row,not-a-domain,Boston,abc,No Email,bad-email",
      "Company Only,harborortho.example.com,Boston,18,,",
    ].join("\n");

    const res = parseAndValidateCompaniesCsv(csv);
    expect(res.totalRows).toBe(4);
    expect(res.validRows).toHaveLength(3);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]?.rowNumber).toBe(4);
    expect(res.errors[0]?.messages.length).toBeGreaterThanOrEqual(3);

    expect(res.inFileDuplicateDomains).toEqual(["brightsmile.example.com"]);
    expect(res.inFileDuplicateEmails).toEqual(["priya@brightsmile.example.com"]);

    expect(res.validRows[0]?.normalizedDomain).toBe("brightsmile.example.com");
    expect(res.validRows[0]?.contact?.email).toBe("priya@brightsmile.example.com");
    expect(res.validRows[2]?.contact).toBeNull();
  });

  it("rejects contact details when contact name is missing", () => {
    const csv = "name,domain,contact_email\nAcme,acme.example.com,sales@acme.example.com";
    const res = parseAndValidateCompaniesCsv(csv);
    expect(res.validRows).toHaveLength(0);
    expect(res.errors[0]?.messages[0]).toMatch(/Contact name is required/);
  });
});
