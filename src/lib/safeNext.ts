import type { Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";

/**
 * A post-login destination from user input: only a same-site relative path (starts with "/", not "//", no
 * backslash, no scheme, no control characters). Anything else falls back to the account page.
 */
export function safeNext(next: unknown, lang: Lang): string {
  const fallback = localePath(lang, "/account");
  if (typeof next !== "string" || next.length === 0 || next.length > 300) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f\u007f]/.test(next)) return fallback;
  // a scheme can't hide after a leading slash, but "/%2F/evil" style decoding tricks are refused too
  let decoded = next;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }
  if (decoded.startsWith("//") || decoded.includes("\\") || /^\/+[a-z][a-z0-9+.-]*:/i.test(decoded)) return fallback;
  return next;
}
