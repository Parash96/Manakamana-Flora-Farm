import { getStore } from "@/data/store";
import { getKhaltiConfig, KHALTI_MIN_PAISA, toPaisa } from "@/lib/khalti";
import { settleKhalti, startKhaltiAttempt } from "@/lib/khaltiFlow";
import { siteBase } from "@/lib/esewaFlow";
import { isPermanentOrderId } from "@/lib/orderSession";
import { clientIp } from "@/lib/clientIp";
import { readJsonBody } from "@/lib/readBody";
import { allow } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 10;
const CHECKED_ATTEMPTS = 3;

const json = (body: unknown, status: number) => Response.json(body, { status });

/**
 * Starts (or restarts) payment for an existing, unpaid Khalti order. Order ids can be enumerated, so the
 * answer contains only Khalti's payment URL (or `{paid:true}` / `{pending:true}`), never anything else about the order.
 */
export async function POST(req: Request): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return json({ error: read.error }, read.status);
  const orderId = (read.body as { orderId?: unknown }).orderId;
  if (typeof orderId !== "string" || !isPermanentOrderId(orderId)) return json({ error: "not-found" }, 404);
  if (!(await allow(`khalti-start:${clientIp(req)}`, 10, new Date()))) return json({ error: "too-many" }, 429);

  const cfg = getKhaltiConfig();
  if (!cfg) return json({ error: "unavailable" }, 503);
  const order = await getStore().getOrder(orderId);
  if (!order || order.payment !== "Khalti" || !order.paymentStatus) return json({ error: "not-found" }, 404); // legacy (arranged) orders have no online payment
  if (order.paymentStatus === "paid") return json({ paid: true }, 200);
  if (toPaisa(order.subtotal) < KHALTI_MIN_PAISA) return json({ error: "too-small" }, 422);
  if ((order.khalti?.attempts ?? 0) >= MAX_ATTEMPTS) return json({ error: "too-many-attempts" }, 409);

  // A redirect may have been lost after the customer paid: ask Khalti about the newest attempts before opening a
  // new payment. Only when every checked attempt is definitely NOT paid do we issue another; unknown means wait.
  const issued = (order.khalti?.pidxs ?? []).slice(-CHECKED_ATTEMPTS).reverse();
  if (issued.length > 0) {
    const r = await settleKhalti(order, cfg, issued);
    if (r === "paid") return json({ paid: true }, 200);
    if (r === "config") return json({ error: "unavailable" }, 503); // bad key: fail closed, same as the orders route
    if (r !== "not-paid") return json({ pending: true }, 200);
  }
  const r = await startKhaltiAttempt(order, cfg, siteBase(req));
  if (r.kind === "ok") return json({ paymentUrl: r.paymentUrl }, 200);
  return json({ error: r.kind === "too-small" ? "too-small" : "unavailable" }, r.kind === "too-small" ? 422 : 503);
}
