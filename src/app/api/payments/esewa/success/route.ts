import { NextResponse } from "next/server";
import { getStore } from "@/data/store";
import { getEsewaConfig, orderIdFromUuid, parseAmount, verifyReturnData } from "@/lib/esewa";
import { orderPageUrl, settleOrder, siteBase } from "@/lib/esewaFlow";
import { clientIp } from "@/lib/clientIp";
import { allow } from "@/lib/rateLimit";
import { isPermanentOrderId } from "@/lib/orderSession";
import { orderTotal } from "@/lib/orderTotal";

export const dynamic = "force-dynamic";

/**
 * eSewa sends the customer here after paying, with ?data=<base64 JSON>. The data is only used to
 * find the order; the order is marked paid ONLY if eSewa's own status API confirms it
 * (the sandbox key is public, so a signed payload alone proves nothing).
 */
export async function GET(req: Request): Promise<Response> {
  const base = siteBase(req);
  const home = NextResponse.redirect(`${base}/`, 303);
  const cfg = getEsewaConfig();
  if (!cfg) return home;

  const data = await verifyReturnData(new URL(req.url).searchParams.get("data"), cfg);
  const oid = data ? orderIdFromUuid(data.transaction_uuid) : null;
  if (!data || !oid || !isPermanentOrderId(oid)) return home;

  const store = getStore();
  const order = await store.getOrder(oid);
  if (!order || order.payment !== "eSewa") return home;
  const go = (p: "success" | "failed" | "pending") => {
    const url = orderPageUrl(base, order, p);
    return url ? NextResponse.redirect(url, 303) : home;
  };

  if (order.paymentStatus === "paid") return go("success"); // repeat hit: idempotent
  if (!order.esewa?.uuids.includes(data.transaction_uuid)) return go("failed");
  if (parseAmount(data.total_amount) !== orderTotal(order)) return go("failed");
  if (data.status === "PENDING" || data.status === "AMBIGUOUS") return go("pending");
  if (data.status !== "COMPLETE") return go("failed");

  // Each settle is an outbound status call: bound it per client (the customer's own return is one hit).
  if (!(await allow(`esewa-return:${clientIp(req)}`, 60, new Date()))) return go("pending");
  const result = await settleOrder(order, cfg, [data.transaction_uuid]);
  return go(result === "paid" ? "success" : result === "pending" || result === "unavailable" ? "pending" : "failed");
}
