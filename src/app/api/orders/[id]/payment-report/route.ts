import { after } from "next/server";
import { getStore } from "@/data/store";
import { clientIp } from "@/lib/clientIp";
import { allow } from "@/lib/rateLimit";
import { readJsonBody } from "@/lib/readBody";
import { isPermanentOrderId } from "@/lib/orderSession";
import { cookieFromHeader } from "@/lib/auth";
import { customerFromRequest } from "@/lib/customerSession";
import { PLACED_COOKIE, canReportFor, readPlacedOrders } from "@/lib/placedOrders";
import { canShowReportBox, normalizeEsewaCode } from "@/lib/paymentReport";
import { buildPaymentReportAlert, paymentReportSubject } from "@/lib/ownerAlert";
import { notifyOwner } from "@/lib/ownerNotify";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

/**
 * "I've paid": the customer who placed an eSewa (own ID/QR) order reports their transaction code. Only a claim for the
 * owner to check: it never marks the order paid. Status order: 429 ip, 404, 403 (auth before state, so strangers learn
 * nothing), 409 not eligible, 400 invalid code, 429 report limit.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const now = new Date();
  if (!(await allow(`payreport:${clientIp(req)}`, 10, now))) return json({ error: "too-many" }, 429);

  const { id } = await ctx.params;
  if (!isPermanentOrderId(id)) return json({ error: "not-found" }, 404);
  const store = getStore();
  const order = await store.getOrder(id);
  if (!order) return json({ error: "not-found" }, 404);

  const placed = await readPlacedOrders(cookieFromHeader(req.headers.get("cookie"), PLACED_COOKIE));
  const me = await customerFromRequest(req).catch(() => null);
  if (!canReportFor(order, { placed, customerId: me?.id })) return json({ error: "forbidden" }, 403);
  if (!canShowReportBox(order)) return json({ error: "not-eligible" }, 409);

  const read = await readJsonBody(req);
  if (!read.ok) return json({ error: read.status === 413 ? "too-large" : "invalid" }, read.status === 413 ? 413 : 400);
  const code = normalizeEsewaCode(read.body.code);
  if (!code) return json({ error: "invalid" }, 400);

  // Eligibility, the 3-report limit and the write happen together inside the store.
  const result = await store.applyPaymentReport(id, code, now);
  if ("error" in result) {
    if (result.error === "limit") return json({ error: "limit" }, 429);
    if (result.error === "not-found") return json({ error: "not-found" }, 404);
    return json({ error: "not-eligible" }, 409);
  }
  if (result.alert) {
    try {
      const task = notifyOwner(
        { subject: paymentReportSubject(result.order), text: buildPaymentReportAlert(result.order, code) },
        { settingsEmail: (await store.getSettings()).email },
      );
      try {
        after(task);
      } catch {
        /* outside a request scope the promise simply runs on its own */
      }
    } catch {
      /* the report is saved; the alert is best effort */
    }
  }
  return json({ ok: true, code: result.order.paymentReport?.code ?? code }, 200);
}
