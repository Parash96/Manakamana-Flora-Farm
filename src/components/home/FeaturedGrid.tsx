"use client";

import { useState } from "react";
import type { CardProduct } from "@/shop/cardProduct";
import { t, type Lang } from "@/i18n/t";
import { ProductCard } from "@/components/ProductCard";

/** How many cards show at first, and how many more each "See more" press adds. */
export const FEATURED_PAGE = 15;

/**
 * The home grid: the first FEATURED_PAGE cards (featured plants first, then the rest of the shop),
 * then a "See more" button that adds the next batch until every plant is shown.
 * The first batch carries data-reveal-item for the section's entrance; later batches appear plainly.
 */
export function FeaturedGrid({ products, lang }: { products: CardProduct[]; lang: Lang }) {
  const [shown, setShown] = useState(FEATURED_PAGE);
  const visible = products.slice(0, shown);
  const left = products.length - visible.length;
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
        {visible.map((p, i) => (
          <li key={p.id} {...(i < FEATURED_PAGE ? { "data-reveal-item": "" } : {})}>
            <ProductCard product={p} lang={lang} />
          </li>
        ))}
      </ul>
      {left > 0 && (
        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => setShown((n) => n + FEATURED_PAGE)}
            className="inline-flex min-h-12 items-center rounded-full border border-cream/40 px-7 text-lg text-cream transition-colors hover:border-leaf hover:text-leaf focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
          >
            {t("home.featuredMore", lang)}
          </button>
        </div>
      )}
    </>
  );
}
