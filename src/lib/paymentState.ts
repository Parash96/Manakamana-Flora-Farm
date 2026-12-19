import type { Order, PaymentMethod } from "@/data/types";

/**
 * What the owner sees about an order's payment, derived from the order alone (no migration, old orders work):
 * - paid: a gateway confirmed it (source "gateway"), or the owner marked it (source "owner")
 * - pending: offline order (cash on delivery, bank transfer, Khalti arranged over WhatsApp) not paid yet
 * - awaiting / failed: an eSewa or Khalti payment started online and not (yet) confirmed
 * - cancelled: cancelled and never paid, so nothing is pending
 */
export type PaymentKind = "paid" | "pending" | "awaiting" | "failed" | "cancelled";

export interface PaymentState {
  state: PaymentKind;
  source: "gateway" | "owner" | null;
  method: PaymentMethod;
  paidAt?: string;
  /** Gateway reference: eSewa refId or Khalti transaction id. */
  ref?: string;
  /** Paid through a gateway in test mode. */
  test?: boolean;
  /** Legacy orders only: Khalti reported a refund after the payment. */
  refunded?: boolean;
  /** The order went through an online payment flow (eSewa, or a legacy Khalti order that has gateway state). */
  online: boolean;
}

type PaymentFields = Pick<Order, "payment" | "paymentStatus" | "esewa" | "khalti" | "manualPayment" | "status">;

/**
 * Online or manual is decided by the saved gateway state, never by the method name: manual eSewa (no merchant
 * account) and legacy Khalti (arranged over WhatsApp) have no esewa/khalti data and no paymentStatus, so they are offline.
 */
export function isOnlineOrder(o: Pick<Order, "payment" | "paymentStatus" | "esewa" | "khalti">): boolean {
  // "Khalti" is for legacy orders only: Khalti was removed, but an old order that has gateway data still counts as online.
  return (o.payment === "eSewa" || o.payment === "Khalti") && !!(o.paymentStatus || o.esewa || o.khalti);
}

export function derivePayment(o: PaymentFields): PaymentState {
  const online = isOnlineOrder(o);
  const base = { method: o.payment, online };
  if (o.paymentStatus === "paid") {
    const khalti = o.payment === "Khalti"; // legacy orders only
    return {
      ...base,
      state: "paid",
      source: "gateway",
      paidAt: khalti ? o.khalti?.paidAt : o.esewa?.paidAt,
      ref: khalti ? o.khalti?.transactionId : o.esewa?.refId,
      test: (khalti ? o.khalti : o.esewa)?.env === "test" || undefined,
      refunded: (khalti && o.khalti?.refunded) || undefined,
    };
  }
  if (o.manualPayment) return { ...base, state: "paid", source: "owner", paidAt: o.manualPayment.paidAt };
  if (o.status === "cancelled") return { ...base, state: "cancelled", source: null };
  if (online) return { ...base, state: o.paymentStatus === "failed" ? "failed" : "awaiting", source: null };
  return { ...base, state: "pending", source: null };
}

/** Not paid yet (and not cancelled): what the "Payment pending" filter and the dashboard count. */
export function isPaymentPending(s: Pick<PaymentState, "state">): boolean {
  return s.state === "pending" || s.state === "awaiting" || s.state === "failed";
}

/** Orders waiting on the owner: new or confirmed. */
export function isOpenOrder(o: Pick<Order, "status">): boolean {
  return o.status === "new" || o.status === "confirmed";
}
