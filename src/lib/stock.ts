import type { DataStore } from "@/data/store";
import type { OrderItem, Product } from "@/data/types";

/** Units per plant across all of an order's lines (stock is counted per plant, not per size). */
function unitsByProduct(items: OrderItem[]): Map<string, number> {
  const units = new Map<string, number>();
  for (const it of items) units.set(it.productId, (units.get(it.productId) ?? 0) + it.qty);
  return units;
}

/**
 * Takes an order's units out of tracked stock (untracked plants are left alone, a count never goes
 * below 0). Call it AFTER the order is saved, for every payment method. It never throws: the order
 * exists, and a failed stock write must not turn it into an error for the customer.
 *
 * Known limit: the shop checks the count when the order arrives and this decrements right after,
 * so two orders for the last unit placed within the same moment can both be accepted (the count
 * then stops at 0). Orders are never rejected after being saved.
 */
export async function reserveStock(store: DataStore, orderId: string, items: OrderItem[]): Promise<Product[]> {
  const tracked: Product[] = [];
  const taken: { productId: string; qty: number }[] = [];
  for (const [productId, qty] of unitsByProduct(items)) {
    try {
      const r = await store.adjustStock(productId, -qty);
      if (r && r.applied < 0) {
        tracked.push(r.product);
        taken.push({ productId, qty: -r.applied });
      }
    } catch (e) {
      console.error(`stock: could not reserve ${qty} of ${productId}`, e);
    }
  }
  // What was really taken (nothing for untracked plants, less when the count hit 0) is what a cancel gives back.
  if (taken.length > 0) {
    try {
      await store.setStockTaken(orderId, taken);
    } catch (e) {
      console.error(`stock: could not record stock taken for ${orderId}`, e);
    }
  }
  return tracked; // the plants whose count changed, so the caller can refresh the shop pages
}

/**
 * Puts a cancelled order's units back, once per order, and only what the order actually took
 * (order.stockTaken). An order with no record (placed before counting, untracked plant, or count
 * already 0) restores nothing. The store hands out the claim a single time, so cancel -> reopen ->
 * cancel never adds twice. Reopening a cancelled order does not take the units out again.
 */
export async function restoreOrderStock(store: DataStore, orderId: string): Promise<Product[]> {
  const order = await store.getOrder(orderId);
  if (!order || !(await store.claimStockReturn(orderId))) return [];
  const tracked: Product[] = [];
  for (const { productId, qty } of order.stockTaken ?? []) {
    const r = await store.adjustStock(productId, qty);
    if (r && r.applied > 0) tracked.push(r.product);
  }
  return tracked;
}
