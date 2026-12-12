const DEVANAGARI_ZERO = 0x0966;

function toAsciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - DEVANAGARI_ZERO));
}

/** Returns national digits (no country code) or null if not a plausible number. */
function nationalDigits(input: string): string | null {
  let d = toAsciiDigits(input).replace(/[^\d]/g, "");
  if (d.startsWith("00977")) d = d.slice(5);
  else if (d.startsWith("977") && d.length >= 12) d = d.slice(3);
  return d.length >= 7 ? d : null;
}

const isMobile = (d: string) => /^9[678]\d{8}$/.test(d);

/** Mobile -> +977XXXXXXXXXX; landline (>= 7 digits) kept as digits; else null. */
export function normalizeNepalPhone(s: string): string | null {
  const d = nationalDigits(s);
  if (!d) return null;
  return isMobile(d) ? `+977${d}` : d;
}

/** Mobile only -> 977XXXXXXXXXX (wa.me format); else null. */
export function toWhatsAppNumber(s: string): string | null {
  const d = nationalDigits(s);
  return d && isMobile(d) ? `977${d}` : null;
}
