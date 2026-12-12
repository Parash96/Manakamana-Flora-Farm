import { formatNumber } from "@/i18n/formatNumber";
import type { Lang } from "@/i18n/t";

export function formatNpr(n: number, lang: Lang): string {
  const amount = formatNumber(Math.round(n), lang);
  return lang === "ne" ? `रु. ${amount}` : `Rs. ${amount}`;
}
