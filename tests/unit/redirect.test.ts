import { describe, expect, it } from "vitest";

import { safeNextPath } from "@/lib/auth/redirect";

describe("safeNextPath", () => {
  it("allows relative same-origin paths", () => {
    expect(safeNextPath("/t/acme-dental/dashboard")).toBe("/t/acme-dental/dashboard");
    expect(safeNextPath("/invite/abc_123?foo=bar")).toBe("/invite/abc_123?foo=bar");
  });

  it("blocks open redirect payloads", () => {
    expect(safeNextPath("https://evil.example/phish")).toBe("/select-workspace");
    expect(safeNextPath("//evil.example/phish")).toBe("/select-workspace");
    expect(safeNextPath("/\\evil.example")).toBe("/select-workspace");
    expect(safeNextPath("javascript:alert(1)")).toBe("/select-workspace");
    expect(safeNextPath("/ok\r\nSet-Cookie: a=1")).toBe("/select-workspace");
  });

  it("returns fallback when empty", () => {
    expect(safeNextPath(null, "/t/acme/dashboard")).toBe("/t/acme/dashboard");
    expect(safeNextPath(undefined)).toBe("/select-workspace");
  });
});
