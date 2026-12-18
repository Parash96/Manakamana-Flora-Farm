import { plantInStock } from "@/data/stock";
import type { Category, Product, Subcategory } from "@/data/types";
import { buildSearchIndex, suggest } from "@/search/index";

export const SORTS = ["price-asc", "price-desc", "name", "newest"] as const;
export type Sort = (typeof SORTS)[number];

export interface ShopQuery {
  category?: Category;
  sub?: Subcategory;
  q?: string;
  sort?: Sort;
  inStockOnly?: boolean;
}

/** Options a customer can actually buy right now (none when the whole plant is off). */
function buyable(p: Pick<Product, "inStock" | "options"> & { stockQty?: number | null }) {
  return plantInStock(p) ? p.options.filter((o) => o.inStock) : [];
}

export function isAvailable(p: Pick<Product, "inStock" | "options"> & { stockQty?: number | null }): boolean {
  return buyable(p).length > 0;
}

/** Lowest price among in-stock options, or null when nothing can be bought. */
export function lowestInStockPrice(p: Pick<Product, "inStock" | "options"> & { stockQty?: number | null }): number | null {
  const o = buyable(p);
  return o.length ? Math.min(...o.map((x) => x.price)) : null;
}

/**
 * Filters and orders products for /shop and the category pages. Pure. Text search reuses the
 * header search's matcher (suggest), so both agree; with a query and no explicit sort, results
 * stay in relevance order. Out-of-stock plants always sort last for the price sorts.
 */
export function filterSort(products: Product[], { category, sub, q, sort, inStockOnly }: ShopQuery): Product[] {
  let list = products.filter(
    (p) => (!category || p.category === category) && (!sub || p.subcategory === sub) && (!inStockOnly || isAvailable(p)),
  );

  const query = q?.trim();
  let relevance: Map<string, number> | null = null;
  if (query) {
    const hits = suggest(buildSearchIndex(list), query, "en", Number.MAX_SAFE_INTEGER);
    relevance = new Map(hits.map((h, i) => [h.slug, i]));
    list = list.filter((p) => relevance!.has(p.slug));
  }

  const cmp = (a: Product, b: Product): number => {
    switch (sort) {
      case "price-asc":
      case "price-desc": {
        const pa = lowestInStockPrice(a);
        const pb = lowestInStockPrice(b);
        if (pa === null || pb === null) return pa === pb ? 0 : pa === null ? 1 : -1;
        return sort === "price-asc" ? pa - pb : pb - pa;
      }
      case "name":
        return a.name.localeCompare(b.name);
      case "newest":
        return b.createdAt.localeCompare(a.createdAt);
      default:
        if (relevance) return relevance.get(a.slug)! - relevance.get(b.slug)!;
        return Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder;
    }
  };
  const tie = (a: Product, b: Product) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  return [...list].sort((a, b) => {
    // plants nobody can buy go last for every ordering
    const ea = Number(!isAvailable(a));
    const eb = Number(!isAvailable(b));
    if (ea !== eb) return ea - eb;
    return cmp(a, b) || tie(a, b);
  });
}

/** Up to `max` plants from the same category, never the plant itself, in-stock first. */
export function relatedPlants(products: Product[], current: Pick<Product, "id" | "category">, max = 4): Product[] {
  return products
    .filter((p) => p.category === current.category && p.id !== current.id)
    .sort((a, b) => Number(!isAvailable(a)) - Number(!isAvailable(b)) || Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder)
    .slice(0, max);
}

export function parseSort(v: string | undefined): Sort | undefined {
  return (SORTS as readonly string[]).includes(v ?? "") ? (v as Sort) : undefined;
}
