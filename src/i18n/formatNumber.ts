import type { Lang } from "./t";

const DEVANAGARI = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];

/** Western grouping: 1,250,000 */
function groupWestern(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Indian/lakh grouping: 12,34,567 */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** Hand-rolled (no Intl). en: 1,250 ; ne: Devanagari digits with lakh grouping. */
export function formatNumber(n: number, lang: Lang): string {
  if (!Number.isFinite(n)) return "";
  const neg = n < 0;
  const [intPart, frac] = Math.abs(n).toString().split(".");
  if (lang === "ne") {
    const out = groupIndian(intPart) + (frac ? `.${frac}` : "");
    return (neg ? "-" : "") + out.replace(/\d/g, (d) => DEVANAGARI[Number(d)]);
  }
  return (neg ? "-" : "") + groupWestern(intPart) + (frac ? `.${frac}` : "");
}
