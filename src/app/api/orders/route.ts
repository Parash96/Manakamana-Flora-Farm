import { getStore } from "@/data/store";
import { orderRequestSchema } from "@/data/schemas";
import type { OrderItem } from "@/data/types";
import { reprice } from "@/cart/reprice";
import { reserveStock } from "@/lib/stock";
import { revalidateProduct } from "@/app/admin/_lib/revalidate";
import { after } from "next/server";
import { orderAlert } from "@/lib/orderMessage";
import { buildOwnerAlert, newOrderSubject } from "@/lib/ownerAlert";
import { notifyOwner } from "@/lib/ownerNotify";
import { manualPayFor } from "@/lib/paymentMode";
import { sendTelegram } from "@/lib/telegram";
import { readJsonBody } from "@/lib/readBody";
import { clientIp } from "@/lib/clientIp";
import { allow, looksLikeBot } from "@/lib/rateLimit";
import { getEsewaConfig, type EsewaForm } from "@/lib/esewa";
import { siteBase, startAttempt } from "@/lib/esewaFlow";
import { quoteForOrder } from "@/lib/deliveryQuote";
import { cookieFromHeader } from "@/lib/auth";
import { PLACED_COOKIE, placedCookieHeader, withPlacedOrder } from "@/lib/placedOrders";
import { customerFromRequest } from "@/lib/customerSession";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

export async function POST(req: Request): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return json({ error: read.error }, read.status);
  const body = read.body;

  const now = new Date();
  if (looksLikeBot(body)) return json({ id: null }, 202);

  const store = getStore();
  const parsed = orderRequestSchema(now).safeParse(body);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const [head, sub] = issue.path;
      const key = head === "customer" ? String(sub ?? "customer") : String(head ?? "lines");
      errors[key] ??= issue.message;
    }
    return json({ errors }, 422);
  }
  // Only well-formed attempts count: a 422 must not burn quota (shared carrier-grade-NAT IPs).
  if (!(await allow(`orders:${clientIp(req)}`, 5, now))) return json({ error: "too-many" }, 429);
  const { lines, customer, lang, pin, quotedFee } = parsed.data;

  const products = (
    await Promise.all([...new Set(lines.map((l) => l.productId))].map((id) => store.getProductById(id)))
  ).filter((p): p is NonNullable<typeof p> => !!p);
  const priced = reprice(lines, products);
  if (priced.notices.length > 0) return json({ notices: priced.notices, lines: priced.lines }, 409);

  // Delivery charge: recomputed here from the pin + stored options; never the client's number.
  const dq = await quoteForOrder(pin, priced.lines, products, await store.getSettings());
  if (!dq.ok) return json({ errors: { pin: dq.error } }, 422);
  if (quotedFee !== undefined && quotedFee !== dq.quote.fee) return json({ deliveryQuote: dq.quote }, 409);

  const byId = new Map(products.map((p) => [p.id, p]));
  const items: OrderItem[] = priced.lines.map((l) => {
    const product = byId.get(l.productId)!;
    const option = product.options.find((o) => o.key === l.optionKey)!;
    return {
      productId: product.id,
      name: product.name,
      optionKey: option.key,
      optionLabel: option.label.en,
      unitPrice: option.price,
      qty: l.qty,
      lineTotal: option.price * l.qty,
    };
  });

  // eSewa is online only when its gateway is configured. Otherwise the order is saved as a normal
  // manual-payment order (no gateway data, no payment status): the customer pays to the owner's own ID / QR and
  // the owner marks it paid (see lib/paymentMode.ts).
  const esewaCfg = customer.payment === "eSewa" ? getEsewaConfig() : null;
  // eSewa with neither the gateway nor our own ID/QR set up is not offered at checkout: refuse a forged request too.
  if (customer.payment === "eSewa" && !esewaCfg && !manualPayFor("eSewa", (await store.getSettings()).payments)) {
    return json({ errors: { payment: "eSewa is not available right now" } }, 422);
  }

  // The owner of the order comes from the session cookie only, never from the body. A missing, stale or
  // invalid session simply places a guest order: checkout never fails because of auth.
  const me = await customerFromRequest(req).catch(() => null);

  const order = await store.createOrder(
    {
      name: customer.name,
      phone: customer.phone,
      ...(customer.email ? { email: customer.email } : {}),
      ...(me ? { customerId: me.id } : {}),
      address: customer.address,
      area: customer.area,
      deliveryDate: customer.deliveryDate,
      payment: customer.payment,
      ...(customer.notes?.trim() ? { notes: customer.notes.trim() } : {}),
      items,
      subtotal: priced.subtotal,
      delivery: "by-distance",
      deliveryQuote: dq.quote,
      status: "new",
      telegramSent: false,
      lang,
      // Online orders start unpaid; manual ones carry no payment state.
      ...(esewaCfg ? { paymentStatus: "pending" as const } : {}),
    },
    now,
  );

  // The order is saved; nothing below may turn this into a failure.
  const reserved = await reserveStock(store, order.id, items);
  if (reserved.length > 0) {
    try {
      revalidateProduct(reserved.map((p) => p.slug)); // the shop shows the new count / sold-out state
    } catch {
      /* the page refreshes on its own schedule */
    }
  }
  const site = process.env.SITE_URL?.replace(/\/$/, "");
  try {
    const { ok } = await sendTelegram(orderAlert(order, site ? `${site}/admin/orders` : undefined));
    await store.markTelegram("order", order.id, ok);
  } catch {
    /* telegramSent stays false */
  }

  // Owner alert (WhatsApp when CallMeBot is set, plus email), best effort, after the response: after() maps to
  // ctx.waitUntil on Workers. notifyOwner never rejects; the try/catch covers settings or after() being unavailable.
  try {
    const task = notifyOwner(
      { subject: newOrderSubject(order), text: buildOwnerAlert(order) },
      { settingsEmail: (await store.getSettings()).email },
    );
    try {
      after(task);
    } catch {
      /* outside a request scope the promise simply runs on its own */
    }
  } catch {
    /* never turns a saved order into a failure */
  }

  let esewa: EsewaForm | undefined;
  if (esewaCfg) {
    try {
      esewa = await startAttempt(order, esewaCfg, siteBase(req));
    } catch {
      /* order is saved; the order page offers "Pay with eSewa again" */
    }
  }
  // Remember in this browser that it placed the order (lets the customer report an eSewa payment later). Only on success.
  const placed = await withPlacedOrder(cookieFromHeader(req.headers.get("cookie"), PLACED_COOKIE), order.id).catch(() => "");
  return Response.json(
    {
      id: order.id,
      ...(esewa ? { esewa } : {}),
      // Configured but could not be started (not the same as unconfigured, which is a manual order).
      ...(esewaCfg && !esewa ? { esewaUnavailable: true } : {}),
    },
    { status: 201, ...(placed ? { headers: { "set-cookie": placedCookieHeader(placed) } } : {}) },
  );
}
