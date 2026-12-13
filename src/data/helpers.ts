import type { Product, ProductFilter, Settings } from "./types";
import { siteFallback } from "../config/site.ts";

export function defaultSettings(): Settings {
  return {
    whatsapp: siteFallback.whatsapp,
    phone: siteFallback.phone,
    email: siteFallback.email,
    address: siteFallback.location,
    mapQuery: siteFallback.mapUrl || siteFallback.location,
    hours: { en: siteFallback.hours, ne: siteFallback.hours },
    social: {
      facebook: siteFallback.facebook,
      instagram: siteFallback.instagram,
      tiktok: siteFallback.tiktok,
    },
    faq: [],
    offer: { enabled: false, text: { en: "", ne: "" } },
    testimonials: [],
  };
}

export function matchesFilter(p: Product, f: ProductFilter = {}): boolean {
  if (f.category && p.category !== f.category) return false;
  if (f.subcategory && p.subcategory !== f.subcategory) return false;
  if (f.featured !== undefined && p.featured !== f.featured) return false;
  if (f.inStock !== undefined && p.inStock !== f.inStock) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    const hay = `${p.name} ${p.localName} ${p.scientificName}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function sortProducts(list: Product[]): Product[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export function applyStock(p: Product, optionKey: string | null, inStock: boolean): Product {
  const updatedAt = new Date().toISOString();
  if (optionKey === null) return { ...p, inStock, updatedAt };
  return {
    ...p,
    options: p.options.map((o) => (o.key === optionKey ? { ...o, inStock } : o)),
    updatedAt,
  };
}
