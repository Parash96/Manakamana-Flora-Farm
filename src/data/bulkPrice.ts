import { z } from "zod";
import { CATEGORIES, PLANT_OPTION_KEYS, type Category, type Product, type Subcategory } from "./types";
import { productSchema } from "./schemas";

/**
 * Bulk rate change for one section of the catalogue. Pure: the server action computes the preview
 * and the final write from the CURRENT stored products with this one function, so client-sent
 * prices are never trusted (only the section, size, method and amount are).
 */
export const BULK_MAX_PERCENT = 500;
export const BULK_MIN_PERCENT = -90;
export const BULK_MAX_AMOUNT = 100_000;

export const bulkPriceRequestSchema = z
  .object({
    category: z.enum(CATEGORIES),
    /** Only meaningful for seasonal: null/undefined = both winter and summer. */
    subcategory: z.enum(["winter", "summer"]).nullish(),
    /** "all" = every size. Supplies have one option ("standard"), so only "all" fits them. */
    optionKey: z.union([z.literal("all"), z.enum(PLANT_OPTION_KEYS)]),
    mode: z.enum(["percent", "amount", "set"]),
    /** percent: -90..500 (signed); amount: signed NPR; set: exact NPR >= 1. */
    value: z.number().finite(),
  })
  .superRefine((r, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["value"], message });
    if (r.category !== "seasonal" && r.subcategory) {
      ctx.addIssue({ code: "custom", path: ["subcategory"], message: "Only seasonal plants have a season" });
    }
    if (r.category === "supplies" && r.optionKey !== "all") {
      ctx.addIssue({ code: "custom", path: ["optionKey"], message: "Supplies have one price: choose all options" });
    }
    if (r.mode === "percent") {
      if (r.value === 0) bad("Enter a percentage other than 0");
      else if (r.value < BULK_MIN_PERCENT || r.value > BULK_MAX_PERCENT) {
        bad(`Percentage must be between ${BULK_MIN_PERCENT}% and +${BULK_MAX_PERCENT}%`);
      }
    } else if (r.mode === "amount") {
      if (r.value === 0) bad("Enter an amount other than 0");
      else if (Math.abs(r.value) > BULK_MAX_AMOUNT) bad(`Amount must be within Rs. ${BULK_MAX_AMOUNT}`);
    } else if (!Number.isInteger(r.value) || r.value < 1 || r.value > BULK_MAX_AMOUNT) {
      bad(`Enter a whole price from Rs. 1 to Rs. ${BULK_MAX_AMOUNT}`);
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

export function newPrice(old: number, req: Pick<BulkPriceRequest, "mode" | "value">): number {
  const raw = req.mode === "percent" ? old * (1 + req.value / 100) : req.mode === "amount" ? old + req.value : req.value;
  return Math.max(1, Math.round(raw));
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
 * Plans the change. Rules: whole rupees (rounded), never below Rs. 1; options a plant does not have
 * are skipped; an unpriced option (Rs. 0) is skipped by percent/amount changes (there is nothing to
 * scale) but "set" prices it; the reference-price flag is left as it is; unchanged prices make no row.
 */
export function planBulkPriceChange(products: Product[], req: BulkPriceRequest, now: Date = new Date()): BulkPlan {
  const rows: BulkPriceRow[] = [];
  const changed: Product[] = [];
  let matched = 0;
  for (const p of products) {
    if (!inSection(p, req.category, req.subcategory)) continue;
    matched++;
    let touched = false;
    const options = p.options.map((o) => {
      if (req.optionKey !== "all" && o.key !== req.optionKey) return o;
      if (req.mode !== "set" && !(o.price > 0)) return o;
      const next = newPrice(o.price, req);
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
  return { rows, products: changed, matched, fingerprint: fingerprintOf(rows) };
}
