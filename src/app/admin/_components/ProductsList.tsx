"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { plantInStock } from "@/data/stock";
import { CATEGORIES, type Product } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { BulkRates } from "./BulkRates";
import { StockSwitch } from "./StockSwitch";
import { card, errorText, input } from "./ui";

const CATEGORY_LABEL: Record<string, string> = {
  perennials: "Perennials",
  seasonal: "Seasonal",
  indoor: "Indoor",
  fruit: "Fruit",
  supplies: "Supplies",
};

type StockFilter = "all" | "in" | "out";

/** Can be bought now: the plant is on, its count (if tracked) is above 0, and some size is on. */
export function isSellable(p: Product): boolean {
  return plantInStock(p) && p.options.some((o) => o.inStock);
}

function StockNote({ p }: { p: Product }) {
  const out = !isSellable(p);
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {out && <span data-testid="out-of-stock-badge" className="rounded-full bg-terracotta/25 px-2 py-0.5 text-xs font-semibold">Out of stock</span>}
      {p.stockQty == null ? (
        <span className="text-base/70">Stock not counted</span>
      ) : (
        <span data-testid="stock-count" className="font-medium">{p.stockQty} in stock</span>
      )}
    </span>
  );
}

export function ProductsList({ products, initialRefOnly = false }: { products: Product[]; initialRefOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [refOnly, setRefOnly] = useState(initialRefOnly);
  const [stock, setStock] = useState<StockFilter>("all");
  const [error, setError] = useState<ReactNode>(null);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!category || p.category === category) &&
        (!refOnly || p.priceIsReference) &&
        (stock === "all" || (stock === "in") === isSellable(p)) &&
        (!needle || `${p.name} ${p.localName}`.toLowerCase().includes(needle)),
    );
  }, [products, q, category, refOnly, stock]);
  const inCount = useMemo(() => products.filter(isSellable).length, [products]);
  const stockTabs: { key: StockFilter; label: string; n: number }[] = [
    { key: "all", label: "All", n: products.length },
    { key: "in", label: "In stock", n: inCount },
    { key: "out", label: "Out of stock", n: products.length - inCount },
  ];

  return (
    <div className="space-y-4">
      <BulkRates products={products} />
      <div className="space-y-3">
        <div role="radiogroup" aria-label="Stock" className="inline-flex max-w-full overflow-x-auto rounded-xl border border-base/15 bg-white p-1">
          {stockTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={stock === t.key}
              onClick={() => setStock(t.key)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base ${
                stock === t.key ? "bg-base text-cream" : "text-base/80 hover:bg-base/5"
              }`}
            >
              {t.label} <span data-testid={`count-${t.key}`} className={stock === t.key ? "text-cream/80" : "text-base/60"}>{t.n}</span>
            </button>
          ))}
        </div>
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
                <StockNote p={p} />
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
