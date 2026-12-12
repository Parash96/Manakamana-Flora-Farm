import { PLANT_OPTIONS, type Product, type ProductImage } from "../types.ts";
import { PLANTS } from "./plants.ts";
import { SUPPLIES } from "./supplies.ts";
import images from "./images.json" with { type: "json" };

export const PLANT_MULTIPLIERS = { "bag-small": 1, "bag-big-7in": 1.4, "pot-small": 1.8, "pot-big": 2.6 } as const;

export const round10 = (n: number): number => Math.round(n / 10) * 10;

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface ImageRecord {
  title?: string;
  author?: string;
  license?: string;
  source?: string;
}

const records = images as Record<string, ImageRecord>;
const STAMP = "2026-01-01T00:00:00.000Z";

/** Gallery image for a slug. url is the 960px file; swap "-960" for "-480" or "-1600" for other sizes. */
export function imageFor(slug: string, alt: string): ProductImage {
  const r = records[slug];
  const credit = r?.author ? `${(r.title ?? "").replace(/^File:/, "")} by ${r.author}, ${r.license ?? ""}` : undefined;
  return { url: `/img/products/${slug}-960.webp`, alt, ...(credit ? { credit } : {}) };
}

export function buildSeedProducts(): Product[] {
  const plants: Product[] = PLANTS.map((p, i) => {
    const slug = slugify(p.name);
    return {
      id: slug,
      slug,
      name: p.name,
      localName: p.localName,
      scientificName: p.scientificName,
      category: p.category,
      subcategory: p.subcategory,
      shortDescription: p.shortDescription,
      description: p.description,
      care: p.care,
      images: [imageFor(slug, p.imageAlt)],
      options: PLANT_OPTIONS.map((o) => ({
        key: o.key,
        label: o.label,
        price: round10(p.basePrice * PLANT_MULTIPLIERS[o.key]),
        inStock: true,
      })),
      inStock: true,
      featured: !!p.featured,
      plantOfTheMonth: !!p.plantOfTheMonth,
      sortOrder: (i + 1) * 10,
      priceIsReference: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    };
  });
  const supplies: Product[] = SUPPLIES.map((s, i) => {
    const slug = slugify(s.name);
    return {
      id: slug,
      slug,
      name: s.name,
      localName: s.localName,
      scientificName: "",
      category: "supplies" as const,
      subcategory: null,
      shortDescription: s.shortDescription,
      description: s.description,
      care: { sunlight: "", water: "", season: "", height: "" },
      images: [imageFor(slug, s.imageAlt)],
      options: s.options.map((o) => ({ ...o, inStock: true })),
      inStock: true,
      featured: !!s.featured,
      plantOfTheMonth: false,
      sortOrder: (PLANTS.length + i + 1) * 10,
      priceIsReference: true,
      createdAt: STAMP,
      updatedAt: STAMP,
    };
  });
  return [...plants, ...supplies];
}
