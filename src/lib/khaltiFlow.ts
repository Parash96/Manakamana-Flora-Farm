import "server-only";
import { getStore } from "@/data/store";
import type { Order } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { sendTelegram } from "@/lib/telegram";
import { initiatePayment, lookupPayment, toPaisa, type InitiateResult, type KhaltiConfig } from "@/lib/khalti";
import { siteFallback } from "@/config/site";

/** Records a new attempt (Khalti's pidx) and returns Khalti's payment URL, or why it could not be started. */
export async function startKhaltiAttempt(order: Order, cfg: KhaltiConfig, base: string): Promise<InitiateResult> {
  const attempt = (order.khalti?.attempts ?? 0) + 1;
  const r = await initiatePayment(cfg, {
    purchaseOrderId: `${order.id}-${attempt}`,
    purchaseOrderName: `${siteFallback.name} order ${order.id}`,
    amountPaisa: toPaisa(order.subtotal),
    returnUrl: `${base}/api/payments/khalti/return?oid=${order.id}`,
    websiteUrl: base,
    customer: { name: order.name, phone: order.phone.replace(/^\+977/, ""), ...(order.email ? { email: order.email } : {}) },
  });
  // Saved BEFORE the customer leaves, so the return can only ever be matched to a pidx we issued for this order.
  if (r.kind === "ok") await getStore().setPayment(order.id, { paymentStatus: "pending", khalti: { env: cfg.env, pidxs: [r.pidx], attempts: attempt } });
  return r;
}

export type SettleResult = "paid" | "pending" | "unavailable" | "not-paid" | "config";

/**
 * Looks up the given pidxs (only ones issued for this order) and marks the order paid on the first
 * "Completed" whose amount equals our subtotal. "paid" is the only state this ever writes.
 * A refund seen on an already-paid order only sets the `refunded` note flag.
 */
export async function settleKhalti(order: Order, cfg: KhaltiConfig, pidxs: string[]): Promise<SettleResult> {
  if (!order.khalti || order.khalti.env !== cfg.env) return order.paymentStatus === "paid" ? "paid" : "not-paid";
  const known = new Set(order.khalti.pidxs);
  const expected = toPaisa(order.subtotal);
  let pending = false;
  let unavailable = false;
  let config = false;
  for (const pidx of pidxs.filter((p) => known.has(p))) {
    const r = await lookupPayment(cfg, pidx, expected);
    if (order.paymentStatus === "paid") {
      if (r.kind === "refunded" && !order.khalti.refunded) {
        await getStore().setPayment(order.id, { khalti: { env: cfg.env, pidxs: [], attempts: 0, refunded: true } });
        await alertRefund(order);
      }
      continue;
    }
    if (r.kind === "complete") {
      const moved = await getStore().setPayment(order.id, {
        paymentStatus: "paid",
        khalti: { env: cfg.env, pidxs: [], attempts: 0, transactionId: r.transactionId, paidAt: new Date().toISOString() },
      });
      if (moved) await alertPaid(order, r.transactionId, cfg); // only the call that really flipped it alerts
      return "paid";
    }
    if (r.kind === "pending") pending = true;
    if (r.kind === "unavailable") unavailable = true;
    if (r.kind === "config") config = true;
  }
  if (order.paymentStatus === "paid") return "paid";
  return pending ? "pending" : unavailable ? "unavailable" : config ? "config" : "not-paid";
}

async function alertPaid(order: Order, transactionId: string, cfg: KhaltiConfig): Promise<void> {
  try {
    const site = process.env.SITE_URL?.replace(/\/$/, "");
    const text = [
      `💰 Khalti payment received${cfg.env === "test" ? " (TEST, not real money)" : ""}`,
      `Order: ${order.id}`,
      `Amount: ${formatNpr(order.subtotal, "en")} (plants; delivery separate)`,
      `Khalti transaction: ${transactionId}`,
      site ? `${site}/admin/orders` : "",
    ]
      .filter(Boolean)
      .join("\n");
    await sendTelegram(text);
  } catch {
    /* an alert failure must never break the payment flow */
  }
}

async function alertRefund(order: Order): Promise<void> {
  try {
    await sendTelegram(`⚠️ Khalti reports a REFUND on a paid order\nOrder: ${order.id}\nCheck your Khalti merchant dashboard before delivering.`);
  } catch {
    /* ignore */
  }
}
