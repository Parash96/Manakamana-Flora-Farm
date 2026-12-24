import "server-only";
import { getStore } from "@/data/store";
import type { Order } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { formatNpr } from "@/lib/money";
import { isPermanentOrderId } from "@/lib/orderSession";
import { orderTotal } from "@/lib/orderTotal";
import { after } from "next/server";
import { buildPaidOnlineAlert, paidOnlineSubject } from "@/lib/ownerAlert";
import { notifyOwner } from "@/lib/ownerNotify";
import { sendTelegram } from "@/lib/telegram";
import { buildEsewaForm, checkStatus, newTransactionUuid, type EsewaConfig, type EsewaForm } from "@/lib/esewa";

export type PaymentOutcome = "success" | "failed" | "pending" | "unavailable";

/** SITE_URL, else the request's own origin. Used for every redirect and for eSewa's return URLs. */
export function siteBase(req: Request): string {
  const env = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (env && /^https?:\/\//.test(env)) return env;
  return new URL(req.url).origin;
}

/** Absolute order-page URL. Only ever built from a stored order (id checked, lang stored). */
export function orderPageUrl(base: string, order: Pick<Order, "id" | "lang">, payment: PaymentOutcome): string | null {
  if (!isPermanentOrderId(order.id)) return null;
  return `${base}${localePath(order.lang, `/order/${order.id}`)}?payment=${payment}`;
}

/** Records a new attempt (fresh unguessable transaction_uuid) and returns the signed form for it. */
export async function startAttempt(order: Order, cfg: EsewaConfig, base: string): Promise<EsewaForm> {
  const attempt = (order.esewa?.attempts ?? 0) + 1;
  const uuid = newTransactionUuid(order.id, attempt);
  // Saved BEFORE the customer leaves, so the return can always be matched to this order.
  await getStore().setPayment(order.id, { paymentStatus: "pending", esewa: { env: cfg.env, uuids: [uuid], attempts: attempt } });
  return buildEsewaForm({
    cfg,
    uuid,
    amount: orderTotal(order),
    successUrl: `${base}/api/payments/esewa/success`,
    failureUrl: `${base}/api/payments/esewa/failure?oid=${order.id}`,
  });
}

/**
 * Asks eSewa about the given attempts (in order) and marks the order paid on the first COMPLETE.
 * "paid" is the only state this ever writes; nothing here can turn a paid order into anything else.
 */
export async function settleOrder(order: Order, cfg: EsewaConfig, uuids: string[]): Promise<"paid" | "pending" | "unavailable" | "not-paid"> {
  if (order.paymentStatus === "paid") return "paid";
  if (!order.esewa || order.esewa.env !== cfg.env) return "not-paid";
  const known = new Set(order.esewa.uuids);
  let pending = false;
  let unavailable = false;
  for (const uuid of uuids.filter((u) => known.has(u))) {
    const r = await checkStatus(cfg, uuid, orderTotal(order));
    if (r.kind === "complete") {
      // setPayment says whether THIS call flipped the order to paid; only then is anyone alerted (concurrent settles
      // from the return, failure and start routes must not alert twice).
      const moved = await getStore().setPayment(order.id, {
        paymentStatus: "paid",
        esewa: { env: cfg.env, uuids: [], attempts: 0, ...(r.refId ? { refId: r.refId } : {}), paidAt: new Date().toISOString() },
      });
      if (moved) {
        await alertPaid(order, r.refId, cfg);
        alertOwnerPaid(order, r.refId, cfg);
      }
      return "paid";
    }
    if (r.kind === "pending") pending = true;
    if (r.kind === "unavailable") unavailable = true;
  }
  return pending ? "pending" : unavailable ? "unavailable" : "not-paid";
}

/** WhatsApp + email to the owner, best effort and never awaited: after() maps to ctx.waitUntil on Workers. */
function alertOwnerPaid(order: Order, refId: string, cfg: EsewaConfig): void {
  try {
    const task = (async () => {
      const settingsEmail = (await getStore().getSettings()).email;
      await notifyOwner(
        { subject: paidOnlineSubject(order), text: buildPaidOnlineAlert(order, { refId, test: cfg.env === "test" }) },
        { settingsEmail },
      );
    })().catch(() => {});
    try {
      after(task);
    } catch {
      /* outside a request scope the promise simply runs on its own */
    }
  } catch {
    /* an alert failure must never break the payment flow */
  }
}

async function alertPaid(order: Order, refId: string, cfg: EsewaConfig): Promise<void> {
  try {
    const site = process.env.SITE_URL?.replace(/\/$/, "");
    const text = [
      `💰 eSewa payment received${cfg.env === "test" ? " (TEST, not real money)" : ""}`,
      `Order: ${order.id}`,
      `Amount: ${formatNpr(orderTotal(order), "en")}`,
      refId ? `eSewa ref: ${refId}` : "",
      site ? `${site}/admin/orders` : "",
    ]
      .filter(Boolean)
      .join("\n");
    await sendTelegram(text);
  } catch {
    /* an alert failure must never break the payment flow */
  }
}
