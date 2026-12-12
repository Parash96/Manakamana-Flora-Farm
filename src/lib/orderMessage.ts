import type { Order } from "@/data/types";
import type { Lang } from "@/i18n/t";
import { formatNpr } from "./money";
import { nepalDateKey } from "./orderId";
import { toWhatsAppNumber } from "./phone";

export type DraftOrder = Omit<Order, "id" | "createdAt" | "status" | "telegramSent"> & { id: string };

/** Message to the owner: always English labels; `lang` only adds a trailing language line. */
export function orderMessage(order: Order | DraftOrder, lang: Lang, opts?: { temporary?: boolean }): string {
  const money = (n: number) => formatNpr(n, "en");
  const lines: string[] = ["🌿 *New Order – Manakamana Flora Farm*", `Order ID: ${order.id}`];
  if (opts?.temporary) lines.push("⚠️ Not recorded online: please confirm by reply.");
  lines.push(`👤 Name: ${order.name}`, `📞 Phone: ${order.phone}`);
  if (order.email) lines.push(`✉️ Email: ${order.email}`);
  lines.push(
    `📍 Address: ${order.address}, Area: ${order.area}`,
    `📅 Delivery date: ${order.deliveryDate}`,
    `💳 Payment: ${order.payment}`,
    "🛒 *Items:*",
  );
  order.items.forEach((it, i) =>
    lines.push(`${i + 1}. ${it.name} (${it.optionLabel}) × ${it.qty} – ${money(it.lineTotal)}`),
  );
  lines.push(
    `Subtotal: ${money(order.subtotal)}`,
    "Delivery: by distance (to be confirmed)",
    `*Total (plants): ${money(order.subtotal)}*`,
  );
  if (order.notes?.trim()) lines.push(`📝 Notes: ${order.notes.trim()}`);
  if (lang === "ne") lines.push("Language: नेपाली");
  return lines.join("\n");
}

export function orderAlert(order: Order | DraftOrder, adminUrl?: string): string {
  const base = orderMessage(order, order.lang);
  return adminUrl ? `${base}\nAdmin: ${adminUrl}` : base;
}

export function leadAlert(
  lead: { name: string; phone: string; productName?: string; question: string },
  adminUrl?: string,
): string {
  const lines = ["💬 New chat lead – Manakamana Flora Farm", `👤 Name: ${lead.name}`, `📞 Phone: ${lead.phone}`];
  if (lead.productName) lines.push(`🌱 Product: ${lead.productName}`);
  lines.push(`❓ Question: ${lead.question}`);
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
