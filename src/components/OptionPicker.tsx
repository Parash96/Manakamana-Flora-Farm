"use client";

import { t, type Lang } from "@/i18n/t";
import type { ProductOption } from "@/data/types";
import { ChevronDown } from "./icons";

/** Compact size picker for cards. Out-of-stock options are disabled and say so. */
export function OptionPicker({
  options,
  value,
  onChange,
  lang,
  disabled = false,
  className = "",
}: {
  options: Pick<ProductOption, "key" | "label" | "inStock">[];
  value: string;
  onChange: (key: string) => void;
  lang: Lang;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        aria-label={t("opt.choose", lang)}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full cursor-pointer appearance-none truncate rounded-full border border-base/15 bg-white/60 pr-9 pl-3.5 text-[16px] lg:text-[0.85rem] text-base transition-colors duration-200 outline-none hover:border-base/40 focus-visible:border-base disabled:cursor-not-allowed disabled:opacity-60"
      >
        {value === "" ? <option value="" className="bg-white text-base">{t("common.outOfStock", lang)}</option> : null}
        {options.map((o) => (
          <option key={o.key} value={o.key} disabled={!o.inStock} className="bg-white text-base">
            {o.label[lang]}
            {o.inStock ? "" : ` ${t("card.outOfStockSuffix", lang)}`}
          </option>
        ))}
      </select>
      <ChevronDown width={16} height={16} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-base/70" />
    </div>
  );
}
