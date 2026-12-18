import { NextResponse } from "next/server";
import { getStore } from "@/data/store";
import { getEsewaConfig } from "@/lib/esewa";
import { orderPageUrl, settleOrder, siteBase } from "@/lib/esewaFlow";
import { clientIp } from "@/lib/clientIp";
import { allow } from "@/lib/rateLimit";
import { isPermanentOrderId } from "@/lib/orderSession";

export const dynamic = "force-dynamic";

/**
 * eSewa sends the customer here on cancel / failure / pending. ?oid= is unauthenticated and ids can be
 * enumerated, so this handler WRITES NOTHING that could hurt: it never marks an order failed. At most it
 * asks eSewa whether a payment actually went through (a lost success redirect) and records "paid".
 */
export async function GET(req: Request): Promise<Response> {
  const base = siteBase(req);
  const home = NextResponse.redirect(`${base}/`, 303);
  // eSewa may append "?data=..." to a URL that already has a query, giving oid="MFF-...-0001?data=...".
  const oid = /^(MFF-\d{8}-\d{4,})/.exec(new URL(req.url).searchParams.get("oid") ?? "")?.[1];
  if (!oid || !isPermanentOrderId(oid)) return home;

  const order = await getStore().getOrder(oid);
  if (!order || order.payment !== "eSewa") return home;
  const go = (p: "success" | "failed" | "pending") => {
    const url = orderPageUrl(base, order, p);
    return url ? NextResponse.redirect(url, 303) : home;
  };
  if (order.paymentStatus === "paid") return go("success");

  const cfg = getEsewaConfig();
  const uuid = order.esewa?.uuids.at(-1);
  if (!cfg || !uuid) return go("failed");
  if (!(await allow(`esewa-return:${clientIp(req)}`, 60, new Date()))) return go("failed");
  const result = await settleOrder(order, cfg, [uuid]);
  return go(result === "paid" ? "success" : result === "pending" ? "pending" : "failed");
}
