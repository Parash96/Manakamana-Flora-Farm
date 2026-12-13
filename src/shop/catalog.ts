import type { Bilingual, Category, Product } from "@/data/types";

/**
 * Compact, serialisable product data the layout hands to the client so the cart can show
 * names/photos and reprice saved lines on load without fetching anything.
 */
export interface CatalogEntry {
  id: string;
  slug: string;
  name: string;
  localName: string;
  category: Category;
  image: string | null;
  inStock: boolean;
  options: { key: string; label: Bilingual; price: number; inStock: boolean }[];
}

export function toCatalogEntry(p: Product): CatalogEntry {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    localName: p.localName,
    category: p.category,
    image: p.images[0]?.url || null,
    inStock: p.inStock,
    options: p.options.map((o) => ({ key: o.key, label: o.label, price: o.price, inStock: o.inStock })),
  };
}

export function toCatalog(products: Product[]): CatalogEntry[] {
  return products.map(toCatalogEntry);
}

/** Default option for cards: small grow bag if available, else the first in-stock option. */
export function defaultOptionKey(p: Pick<Product, "inStock" | "options">): string | null {
  if (!p.inStock) return null;
  const bag = p.options.find((o) => o.key === "bag-small" && o.inStock);
  return (bag ?? p.options.find((o) => o.inStock))?.key ?? null;
}
