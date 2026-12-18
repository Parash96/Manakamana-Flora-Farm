"use server";

import { getStore } from "@/data/store";
import { bulkPriceRequestSchema, planBulkPriceChange, type BulkPriceRow } from "@/data/bulkPrice";
import { requireAdmin } from "@/lib/adminSession";
import { revalidateProduct } from "./_lib/revalidate";

// Server actions of the admin panel (bulk rates, seen orders). The older actions stay in actions.ts.

/** The owner opened (expanded) an order. Only this explicit call marks it seen, never listing or prefetching. */
export async function openOrder(id: string): Promise<void> {
  await requireAdmin();
  await getStore().markOrderSeen(String(id), new Date());
}

export type BulkPreview =
  | { ok: true; rows: BulkPriceRow[]; products: number; matched: number; fingerprint: string }
  | { ok: false; error: string };

async function plan(input: unknown) {
  const parsed = bulkPriceRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message } as const;
  // Prices come from the stored products every time; the client only says WHICH section and HOW.
  const products = await getStore().listProducts();
  return { ok: true, req: parsed.data, plan: planBulkPriceChange(products, parsed.data) } as const;
}

/** Old -> new for every price the change would touch. Writes nothing. */
export async function previewBulkPrices(input: unknown): Promise<BulkPreview> {
  await requireAdmin();
  const r = await plan(input);
  if (!r.ok) return r;
  if (r.plan.matched === 0) return { ok: false, error: "No products in that section" };
  if (r.plan.rows.length === 0) return { ok: false, error: "Nothing would change: every price already matches" };
  return { ok: true, rows: r.plan.rows, products: r.plan.products.length, matched: r.plan.matched, fingerprint: r.plan.fingerprint };
}

/**
 * Applies the change. It recomputes from the current prices and refuses when the result differs from
 * what the owner previewed (`fingerprint`), e.g. a price was edited in between.
 */
export async function applyBulkPrices(
  input: unknown,
  fingerprint: string,
): Promise<{ ok: true; products: number; prices: number } | { ok: false; error: string }> {
  await requireAdmin();
  const r = await plan(input);
  if (!r.ok) return r;
  if (r.plan.rows.length === 0) return { ok: false, error: "Nothing would change: every price already matches" };
  if (r.plan.fingerprint !== fingerprint) {
    return { ok: false, error: "Prices changed since the preview. Preview again to see the new numbers." };
  }
  // Only the prices are written (re-read per product in the store), never the preview-time product.
  const byProduct = new Map<string, Record<string, number>>();
  for (const row of r.plan.rows) byProduct.set(row.productId, { ...byProduct.get(row.productId), [row.optionKey]: row.newPrice });
  await getStore().setOptionPrices([...byProduct].map(([id, prices]) => ({ id, prices })));
  revalidateProduct(r.plan.products.map((p) => p.slug), r.req.category);
  return { ok: true, products: r.plan.products.length, prices: r.plan.rows.length };
}
