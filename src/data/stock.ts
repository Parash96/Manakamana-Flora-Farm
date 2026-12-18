import type { Product, ProductOption } from "./types";

/**
 * The one stock rule. Stock is counted per plant (all sizes together), not per size, so
 * `stockQty` sits on the product while `inStock` stays the owner's manual Out-of-stock switch
 * (per plant and per size). Not tracked (null/undefined) means only the switches decide.
 */
type Stocked = Pick<Product, "inStock" | "options"> & { stockQty?: number | null };

/** True while the tracked count (if any) is above zero. */
export function hasStockLeft(p: Pick<Stocked, "stockQty">): boolean {
  return p.stockQty == null || p.stockQty > 0;
}

/** The plant can be sold at all: switched on and not counted down to 0. */
export function plantInStock(p: Stocked): boolean {
  return p.inStock && hasStockLeft(p);
}

/** This size of this plant can be bought right now. */
export function isAvailable(p: Stocked, option: Pick<ProductOption, "inStock">): boolean {
  return p.inStock && option.inStock && hasStockLeft(p);
}

/** Units a customer may still order: the tracked count, or Infinity when not tracked. */
export function unitsAvailable(p: Pick<Stocked, "stockQty">): number {
  return p.stockQty == null ? Infinity : Math.max(0, p.stockQty);
}
