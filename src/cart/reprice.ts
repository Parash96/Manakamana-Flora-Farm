import type { Product } from "@/data/types";
import type { CartLine } from "./cartStore";

export type RepriceNotice = { productId: string; optionKey: string; kind: "price" | "out-of-stock" | "removed" };

export function reprice(
  lines: CartLine[],
  products: Product[],
): { lines: CartLine[]; notices: RepriceNotice[]; subtotal: number } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const out: CartLine[] = [];
  const notices: RepriceNotice[] = [];
  for (const line of lines) {
    const note = (kind: RepriceNotice["kind"]) =>
      notices.push({ productId: line.productId, optionKey: line.optionKey, kind });
    const product = byId.get(line.productId);
    if (!product) {
      note("removed");
      continue;
    }
    const option = product.options.find((o) => o.key === line.optionKey);
    if (!option || !product.inStock || !option.inStock) {
      note("out-of-stock");
      continue;
    }
    if (option.price !== line.unitPrice) {
      note("price");
      out.push({ ...line, unitPrice: option.price });
    } else out.push(line);
  }
  const subtotal = out.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  return { lines: out, notices, subtotal };
}
