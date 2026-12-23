import { z } from "zod";
import { nepalDateKey } from "@/lib/orderId";
import { normalizeNepalPhone } from "@/lib/phone";
import { isOwnUploadUrl } from "@/lib/uploadUrl";
import { CATEGORIES, CHECKOUT_AREAS, DELIVERY_LOADS, CHECKOUT_PAYMENT_METHODS, ORDER_AREAS, PAYMENT_METHODS } from "./types";

const bilingual = z.object({ en: z.string(), ne: z.string() });

export const OPTION_KEY_RE = /^[a-z0-9-]+$/;
export const MAX_OPTIONS = 8;
export const MAX_OPTION_LABEL = 40;

export const productOptionSchema = z.object({
  key: z.string().regex(OPTION_KEY_RE, "option key: use a-z, 0-9 and -"),
  label: z.object({
    en: z.string().trim().min(1, "size name (English) is required").max(MAX_OPTION_LABEL),
    ne: z.string().max(MAX_OPTION_LABEL),
  }),
  price: z.number().int().min(0),
  inStock: z.boolean(),
  load: z.enum(DELIVERY_LOADS).optional(),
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
    options: z.array(productOptionSchema).min(1).max(MAX_OPTIONS),
    inStock: z.boolean(),
    stockQty: z.number().int().min(0).nullable().optional(),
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
  deliveryQuote: z
    .object({
      fee: z.number().int().min(0),
      vehicle: z.enum(["bike", "car"]),
      reason: z.string(),
      distanceKm: z.number().min(0),
      lat: z.number(),
      lng: z.number(),
      routed: z.boolean(),
    })
    .optional(),
  status: z.enum(["new", "confirmed", "delivered", "cancelled"]),
  telegramSent: z.boolean(),
  lang: z.enum(["en", "ne"]),
  paymentStatus: z.enum(["pending", "paid", "failed"]).optional(),
  seenAt: z.string().optional(),
  manualPayment: z.object({ paidAt: z.string(), by: z.literal("owner") }).optional(),
  paymentReport: z.object({ code: z.string(), reportedAt: z.string(), count: z.number().int().min(1) }).optional(),
  stockReturned: z.boolean().optional(),
  stockTaken: z.array(z.object({ productId: z.string(), qty: z.number().int().min(1) })).optional(),
  esewa: z
    .object({
      env: z.enum(["test", "live"]),
      uuids: z.array(z.string()),
      attempts: z.number().int().min(0),
      refId: z.string().optional(),
      paidAt: z.string().optional(),
    })
    .optional(),
  // Legacy orders only (Khalti was removed): old rows still parse; nothing writes this any more.
  khalti: z
    .object({
      env: z.enum(["test", "live"]),
      pidxs: z.array(z.string()),
      attempts: z.number().int().min(0),
      transactionId: z.string().optional(),
      paidAt: z.string().optional(),
      refunded: z.boolean().optional(),
    })
    .optional(),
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

/** Plain text only: trimmed, length-capped, no markup characters or control characters. */
const plain = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .refine((v) => !/[<>\u0000-\u001f\u007f]/.test(v), "Use plain text only (no < or >)");
const qrUrl = z.string().trim().refine((v) => v === "" || isOwnUploadUrl(v), "Upload the QR image here; links to other sites are not allowed");

export const manualPaymentsSchema = z.object({
  bank: z.object({
    show: z.boolean(),
    bankName: plain(80),
    accountName: plain(80),
    accountNumber: plain(40),
    branch: plain(80),
    qrUrl,
  }),
  esewa: z.object({ show: z.boolean(), id: plain(40), name: plain(80), qrUrl }),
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
  payments: manualPaymentsSchema,
  delivery: z
    .object({
      bike: z.object({ base: z.number().int().min(0), perKm: z.number().int().min(0) }),
      car: z.object({ base: z.number().int().min(0), perKm: z.number().int().min(0) }),
    })
    .optional(),
});

// ---- Public API request bodies (server-validated; keys match client form fields) ----

const NEPAL_TOMORROW_MS = 24 * 3600 * 1000;

/** YYYY-MM-DD of tomorrow in Nepal time. */
export function nepalTomorrow(now: Date): string {
  const k = nepalDateKey(new Date(now.getTime() + NEPAL_TOMORROW_MS));
  return `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6)}`;
}

const phoneField = z
  .string()
  .trim()
  .min(1, "Phone is required")
  .transform((v, ctx) => {
    const n = normalizeNepalPhone(v);
    if (!n) ctx.addIssue({ code: "custom", message: "Enter a valid phone number" });
    return n ?? v;
  });

export const cartLineSchema = z.object({
  productId: z.string().min(1).max(64),
  slug: z.string().max(64),
  optionKey: z.string().min(1),
  qty: z.number().int().min(1).max(99),
  unitPrice: z.number().int().min(0),
});

export function customerSchema(now: Date) {
  const tomorrow = nepalTomorrow(now);
  return z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
    phone: phoneField,
    email: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || z.email().safeParse(v).success, "Enter a valid email"),
    address: z.string().trim().min(1, "Address is required").max(300, "Address is too long"),
    area: z.enum(CHECKOUT_AREAS, "Choose an area"),
    deliveryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a delivery date")
      .refine((d) => !Number.isNaN(Date.parse(d)), "Choose a delivery date")
      .refine((d) => d >= tomorrow, "Delivery date must be tomorrow or later"),
    payment: z.enum(CHECKOUT_PAYMENT_METHODS, "Choose a payment method"),
    notes: z.string().max(500, "Notes are too long").optional(),
  });
}

export const deliveryPinSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const orderRequestSchema = (now: Date) =>
  z.object({
    lines: z.array(cartLineSchema).min(1, "Your cart is empty").max(50, "Too many items"),
    customer: customerSchema(now),
    lang: z.enum(["en", "ne"]).catch("en"),
    /** Where to deliver (top level, not in `customer`). Checked against the Pokhara outline on the server. */
    pin: deliveryPinSchema,
    /** The delivery fee the customer saw. If the server's number differs, it answers 409 so they re-confirm. */
    quotedFee: z.number().int().min(0).max(100_000).optional(),
  });

export const leadRequestSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
  phone: phoneField,
  productId: z.string().max(64).optional(),
  topic: z.string().max(200).default(""),
  question: z.string().trim().max(1000).default(""),
  transcript: z
    .array(z.object({ role: z.enum(["user", "bot"]), text: z.string().max(2000) }))
    .max(100)
    .default([]),
  lang: z.enum(["en", "ne"]).catch("en"),
});
