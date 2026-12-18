import { getStore } from "@/data/store";
import { getEsewaConfig } from "@/lib/esewa";
import { settleOrder, siteBase, startAttempt } from "@/lib/esewaFlow";
import { isPermanentOrderId } from "@/lib/orderSession";
import { clientIp } from "@/lib/clientIp";
import { readJsonBody } from "@/lib/readBody";
import { allow } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

/**
 * Starts (or restarts) payment for an existing, unpaid eSewa order. Order ids can be enumerated, so the
 * answer contains only the signed form (or `{paid:true}`), never anything else about the order.
 */
export async function POST(req: Request): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return json({ error: read.error }, read.status);
  const orderId = (read.body as { orderId?: unknown }).orderId;
  if (typeof orderId !== "string" || !isPermanentOrderId(orderId)) return json({ error: "not-found" }, 404);
  if (!(await allow(`esewa-start:${clientIp(req)}`, 10, new Date()))) return json({ error: "too-many" }, 429);

  const cfg = getEsewaConfig();
  if (!cfg) return json({ error: "unavailable" }, 503);
  const order = await getStore().getOrder(orderId);
  if (!order || order.payment !== "eSewa") return json({ error: "not-found" }, 404);
  if (order.paymentStatus === "paid") return json({ paid: true }, 200);

  // A redirect may have been lost after the customer paid: ask eSewa about every attempt (newest first) before
  // offering a new form, otherwise they could be charged twice.
  const issued = [...(order.esewa?.uuids ?? [])].reverse();
  if (issued.length > 0) {
    const r = await settleOrder(order, cfg, issued);
    if (r === "paid") return json({ paid: true }, 200);
  }
  const { action, fields } = await startAttempt(order, cfg, siteBase(req));
  return json({ action, fields }, 200);
}
