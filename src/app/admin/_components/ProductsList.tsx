"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { plantInStock } from "@/data/stock";
import { CATEGORIES, type Product } from "@/data/types";
import { BulkRates } from "./BulkRates";
import { OptionPriceInput } from "./OptionPriceInput";
import { ProductRowActions } from "./ProductRowActions";
import { StockSwitch } from "./StockSwitch";
import { card, errorText, input, okText } from "./ui";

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

export function ProductsList({
  products: all,
  initialRefOnly = false,
  savedId,
}: {
  products: Product[];
  initialRefOnly?: boolean;
  /** The plant just saved on its edit page (from ?saved=): shows a "Saved" note and marks its row. */
  savedId?: string;
}) {
  const savedName = savedId ? all.find((p) => p.id === savedId)?.name : undefined;
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const products = useMemo(() => all.filter((p) => !gone.has(p.id)), [all, gone]);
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
      {savedName && <p role="status" data-testid="saved-note" className={okText}>Saved {savedName}.</p>}
      {error && <p role="alert" className={errorText}>{error}</p>}
      <ul className="space-y-3">
        {shown.map((p) => (
          <li key={p.id} id={`p-${p.id}`} className={`${card} scroll-mt-20 ${p.id === savedId ? "ring-2 ring-leaf" : ""}`}>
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
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-x-3 gap-y-2 sm:grid-cols-2">
              {p.options.map((o) => (
                <li key={o.key} className="flex flex-col gap-1 rounded-xl bg-cream/60 py-2 pr-1 pl-3">
                  <span className="block text-sm leading-tight">{o.label.en}</span>
                  <span className="flex items-center gap-1">
                    <OptionPriceInput productId={p.id} optionKey={o.key} price={o.price} label={`${p.name} — ${o.label.en} price`} onError={setError} />
                    <StockSwitch productId={p.id} optionKey={o.key} initial={o.inStock} label={`${p.name} — ${o.label.en} in stock`} onError={setError} />
                  </span>
                </li>
              ))}
            </ul>
            <ProductRowActions product={p} onError={setError} onDeleted={(id) => setGone((g) => new Set(g).add(id))} />
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="py-8 text-center text-base/70">No plants match.</p>}
    </div>
  );
}
