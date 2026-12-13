"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CATEGORIES } from "@/data/types";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { SORTS, type Sort } from "@/shop/query";
import { ChevronDown, SearchIcon } from "./icons";

export interface ShopParams {
  q: string;
  category: string;
  sort: Sort | "";
  stock: boolean;
}

/**
 * Search, category, sort and "in stock only" for /shop. Every change rewrites the URL
 * (router.replace, no scroll jump), so the results are shareable and the server renders them.
 */
export function ShopControls({ lang, params }: { lang: Lang; params: ShopParams }) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState(params.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(params);
  useEffect(() => {
    latest.current = params;
    setQ(params.q);
  }, [params]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const apply = (patch: Partial<ShopParams>) => {
    const next = { ...latest.current, ...patch };
    const sp = new URLSearchParams();
    if (next.q.trim()) sp.set("q", next.q.trim());
    if (next.category) sp.set("category", next.category);
    if (next.sort) sp.set("sort", next.sort);
    if (next.stock) sp.set("stock", "1");
    const qs = sp.toString();
    latest.current = next;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const field =
    "h-12 w-full appearance-none rounded-full border border-cream/20 bg-cream/[0.06] pl-4 text-cream outline-none transition-colors hover:border-cream/40 focus-visible:border-leaf";

  return (
    <form
      role="search"
      aria-label={t("shop.searchLabel", lang)}
      onSubmit={(e) => {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        apply({ q });
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_14rem_14rem]">
        <label className="relative block">
          <span className="sr-only">{t("shop.searchLabel", lang)}</span>
          <SearchIcon width={20} height={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-cream/60" />
          <input
            type="search"
            name="q"
            value={q}
            placeholder={t("shop.searchPlaceholder", lang)}
            onChange={(e) => {
              setQ(e.target.value);
              if (timer.current) clearTimeout(timer.current);
              const v = e.target.value;
              timer.current = setTimeout(() => apply({ q: v }), 280);
            }}
            className={`${field} pr-4 pl-11 placeholder:text-cream/45`}
          />
        </label>
        <label className="relative block">
          <span className="sr-only">{t("shop.categoryLabel", lang)}</span>
          <select name="category" value={params.category} onChange={(e) => apply({ category: e.target.value })} className={`${field} pr-10`}>
            <option value="">{t("cat.all", lang)}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`cat.${c}` as DictKey, lang)}
              </option>
            ))}
          </select>
          <ChevronDown width={18} height={18} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-cream/60" />
        </label>
        <label className="relative block">
          <span className="sr-only">{t("shop.sortLabel", lang)}</span>
          <select name="sort" value={params.sort} onChange={(e) => apply({ sort: e.target.value as Sort | "" })} className={`${field} pr-10`}>
            <option value="">{t("sort.featured", lang)}</option>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`sort.${s}` as DictKey, lang)}
              </option>
            ))}
          </select>
          <ChevronDown width={18} height={18} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-cream/60" />
        </label>
      </div>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 self-start text-cream/85">
        <input
          type="checkbox"
          name="stock"
          value="1"
          checked={params.stock}
          onChange={(e) => apply({ stock: e.target.checked })}
          className="h-5 w-5 cursor-pointer accent-[#7bc67b]"
        />
        {t("shop.inStockOnly", lang)}
      </label>
      <noscript>
        <button type="submit" className="rounded-full bg-terracotta px-5 py-2 font-semibold text-base">
          {t("common.search", lang)}
        </button>
      </noscript>
    </form>
  );
}
