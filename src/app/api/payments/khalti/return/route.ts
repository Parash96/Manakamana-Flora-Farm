import { NextResponse } from "next/server";
import { getStore } from "@/data/store";
import { getKhaltiConfig } from "@/lib/khalti";
import { settleKhalti } from "@/lib/khaltiFlow";
import { orderPageUrl, siteBase } from "@/lib/esewaFlow";
import { clientIp } from "@/lib/clientIp";
import { allow } from "@/lib/rateLimit";
import { isPermanentOrderId } from "@/lib/orderSession";

export const dynamic = "force-dynamic";

/**
 * Khalti sends the customer here (success, cancel or pending alike) with ?pidx=&status=&amount=&purchase_order_id=...
 * None of those values is trusted. ?oid= (ours) only finds the order; the pidx must be one WE issued for that
 * order, and the order is marked paid only if Khalti's lookup API confirms it with the right amount.
 * Nothing here ever marks an order failed: a cancel simply shows the failed banner.
 */
export async function GET(req: Request): Promise<Response> {
  const base = siteBase(req);
  const home = NextResponse.redirect(`${base}/`, 303);
  const q = new URL(req.url).searchParams;
  const oid = /^(MFF-\d{8}-\d{4,})/.exec(q.get("oid") ?? "")?.[1];
  const pidx = q.get("pidx") ?? "";
  if (!oid || !isPermanentOrderId(oid)) return home;

  const order = await getStore().getOrder(oid);
  if (!order || order.payment !== "Khalti" || !order.khalti) return home;
  const go = (p: "success" | "failed" | "pending" | "unavailable") => {
    const url = orderPageUrl(base, order, p);
    return url ? NextResponse.redirect(url, 303) : home;
  };
  const cfg = getKhaltiConfig();
  if (order.paymentStatus === "paid") {
    // Repeat hit: idempotent. Its only side effect is noticing a later refund (a note flag + alert; "paid" stays final).
    if (cfg && !order.khalti.refunded && order.khalti.pidxs.includes(pidx) && (await allow(`khalti-return:${clientIp(req)}`, 60, new Date()))) {
      await settleKhalti(order, cfg, [pidx]);
    }
    return go("success");
  }
  if (!cfg) return go("unavailable");
  // Only a pidx issued for this order; an unknown one gets the newest attempt looked up instead of being believed.
  const target = order.khalti.pidxs.includes(pidx) ? pidx : order.khalti.pidxs.at(-1);
  if (!target) return go("failed");
  // Each settle is an outbound lookup: bound it per client (the customer's own return is one hit).
  if (!(await allow(`khalti-return:${clientIp(req)}`, 60, new Date()))) return go("pending");
  const result = await settleKhalti(order, cfg, [target]);
  return go(result === "paid" ? "success" : result === "pending" || result === "unavailable" ? "pending" : result === "config" ? "unavailable" : "failed");
}
