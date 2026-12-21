import type { Order, PaymentMethod, Vehicle } from "@/data/types";

/**
 * What the PUBLIC order page may show. Order ids are sequential and guessable, so this carries no
 * customer name, phone, address or map pin: only what the customer needs to pay and to see what they ordered.
 */
export interface OrderView {
  payment: PaymentMethod;
  items: Array<{ name: string; optionLabel: string; qty: number; lineTotal: number }>;
  subtotal: number;
  deliveryQuote?: { fee: number; vehicle: Vehicle; reason: string; distanceKm: number };
}

export function toOrderView(o: Order): OrderView {
  const q = o.deliveryQuote;
  return {
    payment: o.payment,
    items: o.items.map((i) => ({ name: i.name, optionLabel: i.optionLabel, qty: i.qty, lineTotal: i.lineTotal })),
    subtotal: o.subtotal,
    ...(q ? { deliveryQuote: { fee: q.fee, vehicle: q.vehicle, reason: q.reason, distanceKm: q.distanceKm } } : {}),
  };
}
