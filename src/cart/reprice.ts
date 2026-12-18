import { isAvailable, unitsAvailable } from "@/data/stock";
import type { Product } from "@/data/types";
import type { CartLine } from "./cartStore";

export type RepriceNotice = {
  productId: string;
  optionKey: string;
  kind: "price" | "out-of-stock" | "removed" | "low-stock";
  /** low-stock: how many units of the plant could still be ordered for this line. */
  available?: number;
};

/** Only id, stock and options are read, so compact catalog entries work too. */
export type PricedProduct = Pick<Product, "id" | "inStock" | "options"> & { stockQty?: number | null };

export function reprice(
  lines: CartLine[],
  products: PricedProduct[],
): { lines: CartLine[]; notices: RepriceNotice[]; subtotal: number } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const out: CartLine[] = [];
  const notices: RepriceNotice[] = [];
  // Stock is counted per plant (all sizes together), so lines of one plant share what is left.
  const left = new Map<string, number>();
  for (const line of lines) {
    const note = (kind: RepriceNotice["kind"], available?: number) =>
      notices.push({ productId: line.productId, optionKey: line.optionKey, kind, ...(available === undefined ? {} : { available }) });
    const product = byId.get(line.productId);
    if (!product) {
      note("removed");
      continue;
    }
    const option = product.options.find((o) => o.key === line.optionKey);
    if (!option || !isAvailable(product, option)) {
      note("out-of-stock");
      continue;
    }
    const remaining = left.get(product.id) ?? unitsAvailable(product);
    const qty = Math.min(line.qty, remaining);
    left.set(product.id, remaining - qty);
    if (qty < 1) {
      note("out-of-stock"); // earlier lines of this plant took the last units
      continue;
    }
    let next = line;
    if (qty < line.qty) {
      note("low-stock", qty);
      next = { ...next, qty };
    }
    if (option.price !== line.unitPrice) {
      note("price");
      next = { ...next, unitPrice: option.price };
    }
    out.push(next);
  }
  const subtotal = out.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  return { lines: out, notices, subtotal };
}
