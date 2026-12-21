import type { DeliveryLoad, DeliveryRates, Category, ManualPayments, ProductImage, Subcategory } from "@/data/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

export interface ProductInput {
  id?: string;
  slug?: string;
  name: string;
  localName: string;
  scientificName: string;
  category: Category;
  subcategory: Subcategory | null;
  shortDescription: string;
  description: string;
  care: { sunlight: string; water: string; season: string; height: string };
  images: ProductImage[];
  /** `key` only for a size that already exists on the saved product; the server makes keys for new rows. */
  options: { key?: string; label: { en: string; ne: string }; price: number; inStock: boolean; load?: DeliveryLoad }[];
  inStock: boolean;
  /** Units on hand for the plant; null/undefined = not counted. */
  stockQty?: number | null;
  featured: boolean;
  plantOfTheMonth: boolean;
}

export interface FaqInput { q: { en: string; ne: string }; a: { en: string; ne: string } }
export interface TestimonialInput { name: string; text: { en: string; ne: string } }

export interface SettingsInput {
  whatsapp: string;
  phone: string;
  email: string;
  address: string;
  mapQuery: string;
  hours: { en: string; ne: string };
  social: { facebook: string; instagram: string; tiktok: string };
  faq: FaqInput[];
  offer: { enabled: boolean; text: { en: string; ne: string } };
  testimonials: TestimonialInput[];
  payments: ManualPayments;
  delivery?: DeliveryRates;
}
