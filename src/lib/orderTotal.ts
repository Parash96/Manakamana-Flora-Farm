import type { Order } from "@/data/types";

/** What the customer pays: plants (subtotal) plus the server-computed delivery charge, when there is one. */
export function orderTotal(o: Pick<Order, "subtotal" | "deliveryQuote">): number {
  return o.subtotal + (o.deliveryQuote?.fee ?? 0);
}
