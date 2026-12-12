import { z } from "zod";
import { CATEGORIES, ORDER_AREAS, PAYMENT_METHODS, PLANT_OPTION_KEYS } from "./types";

const bilingual = z.object({ en: z.string(), ne: z.string() });

export const productOptionSchema = z.object({
  key: z.string().min(1),
  label: bilingual,
  price: z.number().int().min(0),
  inStock: z.boolean(),
});

export const productSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    name: z.string().min(1),
    localName: z.string(),
    scientificName: z.string(),
    category: z.enum(CATEGORIES),
    subcategory: z.enum(["winter", "summer"]).nullable(),
    shortDescription: z.string(),
    description: z.string(),
    care: z.object({ sunlight: z.string(), water: z.string(), season: z.string(), height: z.string() }),
    images: z.array(z.object({ url: z.string(), alt: z.string(), credit: z.string().optional() })),
    options: z.array(productOptionSchema).min(1),
    inStock: z.boolean(),
    featured: z.boolean(),
    plantOfTheMonth: z.boolean(),
    sortOrder: z.number(),
    priceIsReference: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .superRefine((p, ctx) => {
    const keys = p.options.map((o) => o.key);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "duplicate option key" });
    }
    if (p.category === "supplies") return;
    const ok =
      keys.length === PLANT_OPTION_KEYS.length && PLANT_OPTION_KEYS.every((k) => keys.includes(k));
    if (!ok) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: `plant options must be exactly: ${PLANT_OPTION_KEYS.join(", ")}`,
      });
    }
  });

export const orderItemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  optionKey: z.string(),
  optionLabel: z.string(),
  unitPrice: z.number().int().min(0),
  qty: z.number().int().min(1),
  lineTotal: z.number().int().min(0),
});

export const orderInputSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().optional(),
  address: z.string().min(1),
  area: z.enum(ORDER_AREAS),
  deliveryDate: z.string().min(1),
  payment: z.enum(PAYMENT_METHODS),
  notes: z.string().optional(),
  items: z.array(orderItemSchema).min(1),
  subtotal: z.number().int().min(0),
  delivery: z.literal("by-distance"),
  status: z.enum(["new", "confirmed", "delivered", "cancelled"]),
  telegramSent: z.boolean(),
  lang: z.enum(["en", "ne"]),
});

export const leadInputSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(1), // required (owner decision D12)
  productId: z.string().optional(),
  topic: z.string(),
  question: z.string(),
  transcript: z.array(z.object({ role: z.enum(["user", "bot"]), text: z.string() })),
  status: z.enum(["new", "handled"]),
  telegramSent: z.boolean(),
  lang: z.enum(["en", "ne"]),
});

export const settingsSchema = z.object({
  whatsapp: z.string(),
  phone: z.string(),
  email: z.string(),
  address: z.string(),
  mapQuery: z.string(),
  hours: bilingual,
  social: z.object({ facebook: z.string(), instagram: z.string(), tiktok: z.string() }),
  faq: z.array(z.object({ id: z.string(), q: bilingual, a: bilingual })),
  offer: z.object({ enabled: z.boolean(), text: bilingual }),
  testimonials: z.array(z.object({ id: z.string(), name: z.string(), text: bilingual })),
});
