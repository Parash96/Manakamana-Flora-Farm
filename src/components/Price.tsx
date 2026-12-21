import { formatNpr } from "@/lib/money";
import type { Lang } from "@/i18n/t";

/** NPR amount in the UI language: "Rs. 1,250" / "रु. १,२५०". */
export function Price({ amount, lang, className = "" }: { amount: number; lang: Lang; className?: string }) {
  return <span className={`tabular-nums lining-nums ${className}`}>{formatNpr(amount, lang)}</span>;
}
