import { isAvailable, plantInStock } from "@/data/stock";
import type { Order, Product } from "@/data/types";
import { featuredOrder } from "@/shop/featuredOrder";

export const PICKED_MAX = 8;
export const PICKED_MIN = 4;
export const AGAIN_MAX = 8;

/** The single "can be bought" rule: switched on, not counted down to 0, and at least one size available. */
function buyable(p: Product): boolean {
  return plantInStock(p) && p.options.some((o) => isAvailable(p, o));
}

/** Cancelled orders and abandoned/failed online payments say nothing about what the customer wants. */
function counts(o: Order): boolean {
  return o.status !== "cancelled" && o.paymentStatus !== "failed";
}

export interface Recommendations {
  pickedForYou: Product[];
  buyAgain: Product[];
}

/**
 * Pure: what to show a returning customer. `products` is the store's list (already sorted); `orders` their own.
 * Picked for you: buyable plants (never supplies) from the categories they buy most (by quantity), not bought before,
 * ties by the shop's featured order; topped up with featured plants when under 4. Buy again: bought products, newest
 * order first, de-duplicated, buyable (supplies allowed).
 */
export function recommendFor(orders: Order[], products: Product[]): Recommendations {
  const used = orders.filter(counts).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  const byId = new Map(products.map((p) => [p.id, p]));
  const ordered = featuredOrder(products);
  const rank = new Map(ordered.map((p, i) => [p.id, i]));

  const bought = new Set<string>();
  const weight = new Map<string, number>();
  const buyAgain: Product[] = [];
  for (const o of used) {
    for (const it of o.items) {
      const p = byId.get(it.productId);
      if (!p) continue; // deleted
      bought.add(p.id);
      weight.set(p.category, (weight.get(p.category) ?? 0) + it.qty);
      if (buyAgain.length < AGAIN_MAX && buyable(p) && !buyAgain.includes(p)) buyAgain.push(p);
    }
  }
  if (bought.size === 0) return { pickedForYou: [], buyAgain: [] };

  const eligible = (p: Product) => p.category !== "supplies" && !bought.has(p.id) && buyable(p);
  const picked = products
    .filter((p) => eligible(p) && (weight.get(p.category) ?? 0) > 0)
    .sort((a, b) => (weight.get(b.category) ?? 0) - (weight.get(a.category) ?? 0) || (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
    .slice(0, PICKED_MAX);
  if (picked.length < PICKED_MIN) {
    for (const p of ordered) {
      if (picked.length >= PICKED_MAX) break;
      if (p.featured && eligible(p) && !picked.includes(p)) picked.push(p);
    }
  }
  return { pickedForYou: picked, buyAgain };
}
