import type { Order, Product } from "@/data/types";

/** Dashboard period: the last 30 days (default) or all time (?period=all). */
export type SalesPeriod = "30d" | "all";
export const PERIOD_DAYS = 30;

export type SalesRow = {
  productId: string;
  /** Current product name, or the name stored on the order line once the product is deleted. */
  name: string;
  units: number;
  revenue: number;
  /** First product image, when the product still exists and has one. */
  image?: string;
  /** false for a product that appears in orders but is no longer in the catalogue. */
  exists: boolean;
};

export function parsePeriod(raw: string | string[] | undefined): SalesPeriod {
  return raw === "all" ? "all" : "30d";
}

/** Sold now: listed in stock and at least one option in stock. */
function sellable(p: Product): boolean {
  return p.inStock && p.options.some((o) => o.inStock);
}

const byName = (a: SalesRow, b: SalesRow) => a.name.localeCompare(b.name);

/**
 * Best and lowest sellers for the admin dashboard.
 *
 * - Units and revenue come from the lines of every order that is not cancelled, created within the
 *   period (30 days back from `now`, boundary included, or all time); all options of a product
 *   count together.
 * - Best: the `limit` products with the most units (ties: more revenue, then name). A deleted
 *   product still counts here, under the name stored on its order lines.
 * - Lowest: among products that exist and can be sold now, the `limit` with the fewest units
 *   (0 sold included; ties: older createdAt, then name). A best seller is never listed again here.
 */
export function rankSales(
  orders: Order[],
  products: Product[],
  { now, period, limit = 3 }: { now: Date; period: SalesPeriod; limit?: number },
): { best: SalesRow[]; lowest: SalesRow[] } {
  const since = period === "30d" ? now.getTime() - PERIOD_DAYS * 86_400_000 : -Infinity;
  const catalogue = new Map(products.map((p) => [p.id, p]));
  const rows = new Map<string, SalesRow>();

  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const at = Date.parse(o.createdAt);
    if (!(at >= since)) continue;
    for (const line of o.items) {
      let row = rows.get(line.productId);
      if (!row) {
        const p = catalogue.get(line.productId);
        row = { productId: line.productId, name: p?.name ?? line.name, units: 0, revenue: 0, exists: !!p, ...(p?.images[0] ? { image: p.images[0].url } : {}) };
        rows.set(line.productId, row);
      }
      row.units += line.qty;
      row.revenue += line.lineTotal;
    }
  }

  const best = [...rows.values()]
    .filter((r) => r.units > 0)
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue || byName(a, b))
    .slice(0, limit);
  const taken = new Set(best.map((r) => r.productId));

  const lowest = products
    .filter((p) => sellable(p) && !taken.has(p.id))
    .map((p) => ({ product: p, row: rows.get(p.id) ?? { productId: p.id, name: p.name, units: 0, revenue: 0, exists: true, ...(p.images[0] ? { image: p.images[0].url } : {}) } }))
    .sort((a, b) => a.row.units - b.row.units || a.product.createdAt.localeCompare(b.product.createdAt) || byName(a.row, b.row))
    .slice(0, limit)
    .map((x) => x.row);

  return { best, lowest };
}
