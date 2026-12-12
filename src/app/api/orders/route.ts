import { getStore } from "@/data/store";
import { orderRequestSchema } from "@/data/schemas";
import type { OrderItem } from "@/data/types";
import { reprice } from "@/cart/reprice";
import { orderAlert, orderMessage } from "@/lib/orderMessage";
import { waUrl } from "@/lib/whatsapp";
import { sendTelegram } from "@/lib/telegram";
import { clientIp } from "@/lib/clientIp";
import { allow, looksLikeBot } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

export async function POST(req: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "bad-json" }, 400);
  }

  const now = new Date();
  if (looksLikeBot(body, now.getTime())) return json({ id: null }, 202);

  const store = getStore();
  if (!(await allow(`orders:${clientIp(req)}`, 5, now))) return json({ error: "too-many" }, 429);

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
  const { lines, customer, lang } = parsed.data;

  const products = (
    await Promise.all([...new Set(lines.map((l) => l.productId))].map((id) => store.getProductById(id)))
  ).filter((p): p is NonNullable<typeof p> => !!p);
  const priced = reprice(lines, products);
  if (priced.notices.length > 0) return json({ notices: priced.notices }, 409);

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
    },
    now,
  );

  // The order is saved; nothing below may turn this into a failure.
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
  return json({ id: order.id, message, waUrl: wa }, 201);
}
