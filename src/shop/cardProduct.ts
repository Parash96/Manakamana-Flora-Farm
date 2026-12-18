import { plantInStock } from "@/data/stock";
import type { Product } from "@/data/types";
import images from "@/data/seed/images.json";

/** What a ProductCard needs. A full Product also fits (without the blur placeholder). */
export type CardProduct = Pick<
  Product,
  "id" | "slug" | "name" | "localName" | "shortDescription" | "category" | "images" | "options" | "inStock"
> & { blur?: string };

const blurs = images as Record<string, { blur?: string }>;

/** Blur placeholder for a seed photo URL (/img/products/<slug>-960.webp); uploads have none. */
export function blurFor(url: string | undefined): string | undefined {
  const m = url && /^\/img\/products\/(.+)-(?:480|960|1600)\.webp$/.exec(url);
  return m ? blurs[m[1]]?.blur : undefined;
}

/**
 * Server-side: trims a Product to the card fields and adds its blur placeholder, so pages don't
 * serialise descriptions/care text into the client payload. Call it in Server Components only
 * (it reads the seed image manifest).
 */
export function toCardProduct(p: Product): CardProduct {
  const image = p.images[0];
  const blur = blurFor(image?.url);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    localName: p.localName,
    shortDescription: p.shortDescription,
    category: p.category,
    images: image ? [image] : [],
    options: p.options,
    inStock: plantInStock(p),
    ...(blur ? { blur } : {}),
  };
}
