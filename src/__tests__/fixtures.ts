import { PLANT_OPTIONS, type Product } from "@/data/types";

export function makeProduct(over: Partial<Product> = {}): Product {
  return {
    id: "p1",
    slug: "rose",
    name: "Rose",
    localName: "गुलाफ",
    scientificName: "Rosa",
    category: "perennials",
    subcategory: null,
    shortDescription: "s",
    description: "d",
    care: { sunlight: "sun", water: "w", season: "all", height: "1m" },
    images: [],
    options: PLANT_OPTIONS.map((o) => ({ key: o.key, label: o.label, price: 100, inStock: true })),
    inStock: true,
    featured: false,
    plantOfTheMonth: false,
    sortOrder: 0,
    priceIsReference: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}
