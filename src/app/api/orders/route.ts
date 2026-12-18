import { getStore } from "@/data/store";
import { orderRequestSchema } from "@/data/schemas";
import type { OrderItem } from "@/data/types";
import { reprice } from "@/cart/reprice";
import { reserveStock } from "@/lib/stock";
import { revalidateProduct } from "@/app/admin/_lib/revalidate";
import { orderAlert, orderMessage } from "@/lib/orderMessage";
import { waUrl } from "@/lib/whatsapp";
import { sendTelegram } from "@/lib/telegram";
import { readJsonBody } from "@/lib/readBody";
import { clientIp } from "@/lib/clientIp";
import { allow, looksLikeBot } from "@/lib/rateLimit";
import { getEsewaConfig, type EsewaForm } from "@/lib/esewa";
import { siteBase, startAttempt } from "@/lib/esewaFlow";
import { getKhaltiConfig, KHALTI_MIN_PAISA, toPaisa } from "@/lib/khalti";
import { startKhaltiAttempt } from "@/lib/khaltiFlow";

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
  const { lines, customer, lang } = parsed.data;

  const products = (
    await Promise.all([...new Set(lines.map((l) => l.productId))].map((id) => store.getProductById(id)))
  ).filter((p): p is NonNullable<typeof p> => !!p);
  const priced = reprice(lines, products);
  if (priced.notices.length > 0) return json({ notices: priced.notices, lines: priced.lines }, 409);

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

  // eSewa and Khalti are online only when their gateway is configured. Otherwise the order is saved as a normal
  // manual-payment order (no gateway data, no payment status): the customer pays to the owner's own ID / QR and
  // the owner marks it paid (see lib/paymentMode.ts).
  const esewaCfg = customer.payment === "eSewa" ? getEsewaConfig() : null;
  const khaltiCfg = customer.payment === "Khalti" ? getKhaltiConfig() : null;
  if (khaltiCfg && toPaisa(priced.subtotal) < KHALTI_MIN_PAISA) return json({ errors: { payment: "khalti-min" } }, 422);

  const order = await store.createOrder(
    {
      name: customer.name,
      phone: customer.phone,
      ...(customer.email ? { email: customer.email } : {}),
      address: customer.address,
      area: customer.area,
      deliveryDate: customer.deliveryDate,
      payment: customer.payment,
      ...(customer.notes?.trim() ? { notes: customer.notes.trim() } : {}),
      items,
      subtotal: priced.subtotal,
      delivery: "by-distance",
      status: "new",
      telegramSent: false,
      lang,
      // Online orders start unpaid; manual ones carry no payment state.
      ...(esewaCfg || khaltiCfg ? { paymentStatus: "pending" as const } : {}),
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

  const message = orderMessage(order, lang);
  let wa: string | null = null;
  try {
    const { whatsapp } = await store.getSettings();
    wa = whatsapp ? waUrl(whatsapp, message) : null;
  } catch {
    /* no WhatsApp link */
  }

  let esewa: EsewaForm | undefined;
  if (esewaCfg) {
    try {
      esewa = await startAttempt(order, esewaCfg, siteBase(req));
    } catch {
      /* order is saved; the order page offers "Pay with eSewa again" */
    }
  }
  let khaltiUrl: string | undefined;
  if (khaltiCfg) {
    try {
      const r = await startKhaltiAttempt(order, khaltiCfg, siteBase(req));
      if (r.kind === "ok") khaltiUrl = r.paymentUrl;
    } catch {
      /* order is saved; the order page offers "Pay with Khalti again" */
    }
  }
  return json(
    {
      id: order.id,
      message,
      waUrl: wa,
      ...(esewa ? { esewa } : {}),
      // Configured but could not be started (not the same as unconfigured, which is a manual order).
      ...(esewaCfg && !esewa ? { esewaUnavailable: true } : {}),
      ...(khaltiUrl ? { khalti: { paymentUrl: khaltiUrl } } : {}),
      ...(khaltiCfg && !khaltiUrl ? { khaltiUnavailable: true } : {}),
    },
    201,
  );
}
