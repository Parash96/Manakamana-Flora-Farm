"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { CATEGORIES, type Product } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { StockSwitch } from "./StockSwitch";
import { card, errorText, input } from "./ui";

const CATEGORY_LABEL: Record<string, string> = {
  perennials: "Perennials",
  seasonal: "Seasonal",
  indoor: "Indoor",
  fruit: "Fruit",
  supplies: "Supplies",
};

export function ProductsList({ products, initialRefOnly = false }: { products: Product[]; initialRefOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [refOnly, setRefOnly] = useState(initialRefOnly);
  const [error, setError] = useState<ReactNode>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!category || p.category === category) &&
        (!refOnly || p.priceIsReference) &&
        (!needle || `${p.name} ${p.localName}`.toLowerCase().includes(needle)),
    );
  }, [products, q, category, refOnly]);

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <input
          type="search"
          aria-label="Search plants"
          placeholder="Search plants"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={input}
        />
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={`${input} !w-auto min-w-40`}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
          <label className="flex min-h-11 items-center gap-2 text-base">
            <input type="checkbox" checked={refOnly} onChange={(e) => setRefOnly(e.target.checked)} className="size-5 accent-terracotta" />
            Reference prices only
          </label>
          <Link href="/admin/products/new" className="ml-auto inline-flex min-h-11 items-center rounded-xl bg-terracotta px-4 font-semibold text-base">
            Add product
          </Link>
        </div>
        <p className="text-sm text-base/70" aria-live="polite">{shown.length} of {products.length} shown</p>
      </div>
      {error && <p role="alert" className={errorText}>{error}</p>}
      <ul className="space-y-3">
        {shown.map((p) => (
          <li key={p.id} className={card}>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.images[0]?.url.replace(/-(960|1600)\.webp$/, "-480.webp") ?? ""}
                alt=""
                width={56}
                height={56}
                className="size-14 shrink-0 rounded-xl bg-base/10 object-cover"
                loading="lazy"
              />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-heading text-lg leading-tight font-semibold">{p.name}</h2>
                <p className="truncate text-sm text-base/70">
                  {CATEGORY_LABEL[p.category]}
                  {p.priceIsReference && <span className="ml-2 rounded-full bg-terracotta/20 px-2 py-0.5 text-xs font-medium">reference prices</span>}
                </p>
              </div>
              <StockSwitch productId={p.id} optionKey={null} initial={p.inStock} label={`${p.name} in stock`} onError={setError} />
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1">
              {p.options.map((o) => (
                <li key={o.key} className="flex items-center justify-between gap-1 rounded-xl bg-cream/60 pl-3">
                  <span className="min-w-0 text-sm leading-tight">
                    <span className="block">{o.label.en}</span>
                    <span className="block font-semibold">{formatNpr(o.price, "en")}</span>
                  </span>
                  <StockSwitch productId={p.id} optionKey={o.key} initial={o.inStock} label={`${p.name} — ${o.label.en} in stock`} onError={setError} />
                </li>
              ))}
            </ul>
            <div className="mt-2 text-right">
              <Link href={`/admin/products/${p.id}`} aria-label={`Edit ${p.name}`} className="inline-flex min-h-11 items-center px-2 font-medium underline underline-offset-4">
                Edit
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="py-8 text-center text-base/70">No plants match.</p>}
    </div>
  );
}
