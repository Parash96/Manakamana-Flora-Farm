"use client";

import { useState } from "react";
import { t, type Lang } from "@/i18n/t";
import { MinusIcon, PlusIcon } from "./icons";

export const MAX_QTY = 99;

/** Quantity 1–99 with − / + buttons and a typeable field (digits only, clamped). */
export function QtyStepper({ value, onChange, lang, name }: { value: number; onChange: (n: number) => void; lang: Lang; name?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const label = name ?? t("product.qty", lang);
  const btn =
    "inline-flex h-12 w-12 items-center justify-center rounded-full text-cream transition-colors hover:bg-cream/10 active:scale-95 disabled:opacity-35 disabled:hover:bg-transparent";
  return (
    <div role="group" aria-label={t("product.qty", lang)} className="inline-flex items-center rounded-full border border-cream/25">
      <button type="button" className={btn} aria-label={t("cart.decrease", lang, { name: label })} disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>
        <MinusIcon width={18} height={18} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={t("product.qty", lang)}
        value={draft ?? String(value)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 3);
          if (digits === "") return setDraft("");
          const n = Math.min(MAX_QTY, Math.max(1, parseInt(digits, 10)));
          setDraft(String(n));
          onChange(n);
        }}
        onBlur={() => setDraft(null)}
        className="h-12 w-12 bg-transparent text-center text-lg font-semibold text-cream tabular-nums outline-none"
      />
      <button type="button" className={btn} aria-label={t("cart.increase", lang, { name: label })} disabled={value >= MAX_QTY} onClick={() => onChange(Math.min(MAX_QTY, value + 1))}>
        <PlusIcon width={18} height={18} />
      </button>
    </div>
  );
}
