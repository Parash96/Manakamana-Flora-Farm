import { z } from "zod";
import { CATEGORIES, type Category, type Product, type Subcategory } from "./types";
import { OPTION_KEY_RE, productSchema } from "./schemas";

/**
 * Bulk rate change for one section of the catalogue. Pure: the server action computes the preview
 * and the final write from the CURRENT stored products with this one function, so client-sent
 * prices are never trusted (only the section and the exact new price per size are).
 */
export const BULK_MAX_AMOUNT = 100_000;
const BULK_MAX_SIZES = 50;

export const bulkPriceRequestSchema = z
  .object({
    category: z.enum(CATEGORIES),
    /** Only meaningful for seasonal: null/undefined = both winter and summer. */
    subcategory: z.enum(["winter", "summer"]).nullish(),
    /** Exact new price (whole rupees) per size key. Plants without a listed size are not touched for it. */
    prices: z
      .record(z.string().regex(OPTION_KEY_RE), z.number().int().min(1).max(BULK_MAX_AMOUNT))
      .refine((p) => Object.keys(p).length >= 1, "Type at least one new price")
      .refine((p) => Object.keys(p).length <= BULK_MAX_SIZES, `At most ${BULK_MAX_SIZES} sizes at once`),
  })
  .superRefine((r, ctx) => {
    if (r.category !== "seasonal" && r.subcategory) {
      ctx.addIssue({ code: "custom", path: ["subcategory"], message: "Only seasonal plants have a season" });
    }
  });

export type BulkPriceRequest = z.infer<typeof bulkPriceRequestSchema>;

export interface BulkPriceRow {
  productId: string;
  name: string;
  optionKey: string;
  optionLabel: string;
  oldPrice: number;
  newPrice: number;
}

export interface BulkPlan {
  rows: BulkPriceRow[];
  /** Products with at least one changed price, already carrying the new prices. */
  products: Product[];
  /** Plants in the section, changed or not. */
  matched: number;
  /** Stable summary of old -> new, so Apply can refuse if the data moved after the preview. */
  fingerprint: string;
}

function fingerprintOf(rows: BulkPriceRow[]): string {
  let h = 5381;
  for (const r of rows) {
    for (const ch of `${r.productId}|${r.optionKey}|${r.oldPrice}|${r.newPrice};`) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  }
  return `${rows.length}:${h.toString(36)}`;
}

export function inSection(p: Product, category: Category, subcategory?: Subcategory | null): boolean {
  return p.category === category && (!subcategory || p.subcategory === subcategory);
}

/**
 * Plans the change. Rules: every option whose key is in `prices` is set to that exact price (an
 * unpriced Rs. 0 option gets priced); plants without a size are skipped for it; a price equal to
 * the current one makes no row; the reference-price flag is left as it is. A requested size that no
 * plant in the section has throws (the form was stale).
 */
export function planBulkPriceChange(products: Product[], req: BulkPriceRequest, now: Date = new Date()): BulkPlan {
  const rows: BulkPriceRow[] = [];
  const changed: Product[] = [];
  const seen = new Set<string>();
  let matched = 0;
  for (const p of products) {
    if (!inSection(p, req.category, req.subcategory)) continue;
    matched++;
    let touched = false;
    const options = p.options.map((o) => {
      if (!Object.hasOwn(req.prices, o.key)) return o;
      seen.add(o.key);
      const next = req.prices[o.key];
      if (next === o.price) return o;
      rows.push({ productId: p.id, name: p.name, optionKey: o.key, optionLabel: o.label.en, oldPrice: o.price, newPrice: next });
      touched = true;
      return { ...o, price: next };
    });
    if (!touched) continue;
    const candidate: Product = { ...p, options, updatedAt: now.toISOString() };
    const ok = productSchema.safeParse(candidate);
    if (!ok.success) throw new Error(`Bulk price change would make "${p.name}" invalid: ${ok.error.issues[0].message}`);
    changed.push(ok.data);
  }
  if (matched > 0) {
    for (const key of Object.keys(req.prices)) {
      if (!seen.has(key)) throw new Error(`No plant in this section has size ${key}`);
    }
  }
  return { rows, products: changed, matched, fingerprint: fingerprintOf(rows) };
}
