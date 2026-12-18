import type { Order } from "@/data/types";

function EsewaBadge({ order }: { order: Order }) {
  const status = order.paymentStatus ?? "pending";
  const tone = status === "paid" ? "bg-leaf/20 text-base" : status === "failed" ? "bg-terracotta/20 text-base" : "bg-base/10 text-base/80";
  return (
    <span data-testid="esewa-badge" className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      {status === "paid" ? "Paid" : status === "failed" ? "Payment failed" : "Awaiting payment"}
      {status === "paid" && order.esewa?.env === "test" ? " (TEST)" : ""}
      {status === "paid" && order.esewa?.refId ? ` · ref ${order.esewa.refId}` : ""}
    </span>
  );
}

/**
 * The payment badge slot of an order row. One branch per online payment method: eSewa today,
 * Khalti next to it later. Cash and bank transfer have no badge.
 */
export function PaymentBadge({ order }: { order: Order }) {
  if (order.payment === "eSewa") return <EsewaBadge order={order} />;
  return null;
}
