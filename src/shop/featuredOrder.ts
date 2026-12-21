import type { Product } from "@/data/types";

/** The shop's featured order: featured plants lead, then the rest, each keeping the store's own sort. Shared by the home page and recommendations. */
export function featuredOrder<T extends Pick<Product, "featured">>(products: T[]): T[] {
  return [...products.filter((p) => p.featured), ...products.filter((p) => !p.featured)];
}
