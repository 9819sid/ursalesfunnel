/**
 * Validates a post-login redirect target. Only same-origin relative paths are
 * allowed, preventing open redirects (e.g. "//evil.com", "https://evil.com").
 */
export function safeNextPath(next: string | null | undefined, fallback = "/select-workspace"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(next)) return fallback;
  try {
    const url = new URL(next, "http://localhost");
    if (url.origin !== "http://localhost") return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
