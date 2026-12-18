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

function KhaltiBadge({ order }: { order: Order }) {
  // Orders saved while Khalti was only "arranged over WhatsApp" have no payment state: no badge.
  if (!order.paymentStatus) return null;
  const status = order.paymentStatus;
  const tone = status === "paid" ? "bg-leaf/20 text-base" : status === "failed" ? "bg-terracotta/20 text-base" : "bg-base/10 text-base/80";
  return (
    <span data-testid="khalti-badge" className="inline-flex flex-wrap items-center gap-1">
      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
        {status === "paid" ? "Paid" : status === "failed" ? "Payment failed" : "Awaiting payment"}
        {status === "paid" && order.khalti?.env === "test" ? " (TEST)" : ""}
        {status === "paid" && order.khalti?.transactionId ? ` · txn ${order.khalti.transactionId}` : ""}
      </span>
      {order.khalti?.refunded ? (
        <span data-testid="khalti-refunded" className="inline-block rounded-full bg-terracotta/30 px-2 py-0.5 text-xs font-semibold text-base">
          Refunded on Khalti: check before delivering
        </span>
      ) : null}
    </span>
  );
}

/**
 * The payment badge slot of an order row. One branch per online payment method: eSewa and Khalti. Cash and bank transfer have no badge.
 */
export function PaymentBadge({ order }: { order: Order }) {
  if (order.payment === "eSewa") return <EsewaBadge order={order} />;
  if (order.payment === "Khalti") return <KhaltiBadge order={order} />;
  return null;
}
