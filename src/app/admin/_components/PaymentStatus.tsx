import type { Order } from "@/data/types";
import { derivePayment, type PaymentKind } from "@/lib/paymentState";
import { paymentLabel } from "../_lib/paymentView";

const TONE: Record<PaymentKind, string> = {
  paid: "border-leaf/50 bg-leaf/25 text-base",
  pending: "border-amber-400/70 bg-amber-100 text-amber-950",
  awaiting: "border-base/20 bg-base/10 text-base",
  failed: "border-terracotta/60 bg-terracotta/25 text-base",
  cancelled: "border-base/15 bg-base/5 text-base/75",
};

const MARK: Record<PaymentKind, string> = { paid: "✓", pending: "●", awaiting: "…", failed: "!", cancelled: "–" };

/**
 * The payment status bar of an order, for every payment method. The one place the display is decided:
 * it reads derivePayment() and nothing else. Keeps the eSewa test id (esewa-badge) for online orders.
 */
export function PaymentStatus({ order }: { order: Pick<Order, "payment" | "paymentStatus" | "esewa" | "khalti" | "manualPayment" | "status"> & { paymentReport?: Order["paymentReport"] } }) {
  const s = derivePayment(order);
  const gateTest = s.online && s.method === "eSewa" ? "esewa-badge" : undefined;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        data-testid={gateTest ?? "payment-pill"}
        data-pay={s.state}
        data-source={s.source ?? undefined}
        data-mark={MARK[s.state]}
        className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm font-semibold before:text-xs before:content-[attr(data-mark)] ${TONE[s.state]}`}
      >
        {paymentLabel(s)}
      </span>
      {order.paymentReport && s.state !== "paid" ? (
        <span
          data-testid="payment-report-badge"
          className="inline-flex min-h-8 items-center rounded-lg border border-amber-400/70 bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-950"
        >
          Payment reported · code {order.paymentReport.code}
        </span>
      ) : null}
    </span>
  );
}
