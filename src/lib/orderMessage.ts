import type { Order } from "@/data/types";
import type { Lang } from "@/i18n/t";
import { formatNpr } from "./money";
import { nepalDateKey } from "./orderId";
import { toWhatsAppNumber } from "./phone";
import { orderTotal } from "./orderTotal";

export type DraftOrder = Omit<Order, "id" | "createdAt" | "status" | "telegramSent"> & { id: string };

/** Message to the owner: always English labels; `lang` only adds a trailing language line. */
export function orderMessage(order: Order | DraftOrder, lang: Lang, opts?: { temporary?: boolean; maxItems?: number }): string {
  const money = (n: number) => formatNpr(n, "en");
  const lines: string[] = ["🌿 *New Order – Plant House Manakamana Nursery*", `Order ID: ${order.id}`];
  if (opts?.temporary) lines.push("⚠️ Not recorded online: please confirm by reply.");
  lines.push(`👤 Name: ${order.name}`, `📞 Phone: ${order.phone}`);
  if (order.email) lines.push(`✉️ Email: ${order.email}`);
  lines.push(
    `📍 Address: ${order.address}, Area: ${order.area}`,
    `📅 Delivery date: ${order.deliveryDate}`,
    // This message is written BY the customer TO the shop: our own bank / eSewa details are never put in it.
    `💳 Payment: ${order.payment}${order.payment === "Bank Transfer" ? " — details shown on the order page" : ""}`,
    "🛒 *Items:*",
  );
  const shown = Math.min(order.items.length, opts?.maxItems ?? order.items.length);
  order.items.slice(0, shown).forEach((it, i) =>
    lines.push(`${i + 1}. ${it.name} (${it.optionLabel}) × ${it.qty} – ${money(it.lineTotal)}`),
  );
  if (shown < order.items.length) lines.push(`…+${order.items.length - shown} more items (see admin)`);
  const q = order.deliveryQuote;
  lines.push(`Subtotal: ${money(order.subtotal)}`);
  if (q) lines.push(`Delivery: ${money(q.fee)} (${q.vehicle}, ${q.distanceKm} km)`, `*Total: ${money(orderTotal(order))}*`);
  else lines.push("Delivery: by distance (to be confirmed)", `*Total (plants): ${money(order.subtotal)}*`);
  if (order.notes?.trim()) lines.push(`📝 Notes: ${order.notes.trim()}`);
  if (lang === "ne") lines.push("Language: नेपाली");
  return lines.join("\n");
}

/** Telegram rejects messages over 4096 chars; stay safely under so an alert can never fail forever. */
const TELEGRAM_SAFE_CHARS = 4000;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function orderAlert(order: Order | DraftOrder, adminUrl?: string): string {
  const tail = adminUrl ? `\nAdmin: ${adminUrl}` : "";
  const build = (o: Order | DraftOrder, maxItems?: number) => orderMessage(o, o.lang, { maxItems }) + tail;
  if (build(order).length < TELEGRAM_SAFE_CHARS) return build(order);
  const trimmed = {
    ...order,
    address: cut(order.address, 300),
    ...(order.notes ? { notes: cut(order.notes, 500) } : {}),
  };
  for (let n = order.items.length - 1; n >= 0; n--) {
    const text = build(trimmed, n);
    if (text.length < TELEGRAM_SAFE_CHARS) return text;
  }
  return cut(build(trimmed, 0), TELEGRAM_SAFE_CHARS);
}

export function leadAlert(
  lead: { name: string; phone: string; productName?: string; question: string },
  adminUrl?: string,
): string {
  const lines = ["💬 New chat lead – Plant House Manakamana Nursery", `👤 Name: ${cut(lead.name, 200)}`, `📞 Phone: ${cut(lead.phone, 50)}`];
  if (lead.productName) lines.push(`🌱 Product: ${cut(lead.productName, 200)}`);
  lines.push(`❓ Question: ${cut(lead.question, 2000)}`);
  const wa = toWhatsAppNumber(lead.phone);
  if (wa) lines.push(`WhatsApp: https://wa.me/${wa}`);
  if (adminUrl) lines.push(`Admin: ${adminUrl}`);
  return lines.join("\n");
}

const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Offline fallback id: MFF-YYYYMMDD-T + 4 random [A-Z0-9]. */
export function tempOrderId(now: Date, rnd: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += ID_CHARS[Math.min(ID_CHARS.length - 1, Math.floor(rnd() * ID_CHARS.length))];
  return `MFF-${nepalDateKey(now)}-T${s}`;
}
