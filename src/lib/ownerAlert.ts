import type { Order } from "@/data/types";
import { formatNpr } from "./money";
import { normalizeNepalPhone, toWhatsAppNumber } from "./phone";
import { orderTotal } from "./orderTotal";

/** CallMeBot sends the message to WhatsApp as one text; stay well inside what it accepts. */
const MAX_CHARS = 1000;
const TIMEOUT_MS = 5000;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

const phoneText = (raw: string) => {
  const n = normalizeNepalPhone(raw);
  return n?.startsWith("+") ? n : cut(oneLine(raw), 30);
};

/**
 * The WhatsApp text the owner receives for a new order. Pure. The phone is plain text
 * (+977...) because WhatsApp turns that into a tappable link but does not linkify tel: URIs.
 */
export function buildOwnerAlert(order: Order): string {
  const money = (n: number) => formatNpr(n, "en");
  const build = (maxItems: number, addressMax: number, notesMax: number): string => {
    const q = order.deliveryQuote;
    const wa = toWhatsAppNumber(order.phone);
    const lines: string[] = [`🌿 New order ${order.id}`, `👤 ${cut(oneLine(order.name), 60)}`, `📞 ${phoneText(order.phone)}`];
    if (wa) lines.push(`💬 https://wa.me/${wa}`);
    lines.push(`📍 ${cut(oneLine(order.address), addressMax)}`);
    if (q) {
      lines.push(`🗺 https://www.google.com/maps?q=${q.lat},${q.lng}`);
      lines.push(`🚚 ${cut(oneLine(q.reason), 80)}`);
    }
    const shown = Math.min(order.items.length, maxItems);
    order.items.slice(0, shown).forEach((it) => lines.push(`• ${cut(it.name, 40)} (${cut(it.optionLabel, 30)}) × ${it.qty}`));
    if (shown < order.items.length) lines.push(`…+${order.items.length - shown} more (see admin)`);
    if (q) lines.push(`Delivery: ${money(q.fee)}`);
    lines.push(`Total: ${money(orderTotal(order))}`, `💳 ${order.payment}`);
    if (order.notes?.trim()) lines.push(`📝 ${cut(oneLine(order.notes), notesMax)}`);
    return lines.join("\n");
  };
  const attempts: Array<[number, number, number]> = [[order.items.length, 200, 150]];
  for (let n = Math.min(order.items.length, 10); n >= 0; n--) attempts.push([n, 120, 80]);
  for (const [n, a, nt] of attempts) {
    const text = build(n, a, nt);
    if (text.length <= MAX_CHARS) return text;
  }
  return cut(build(0, 80, 40), MAX_CHARS);
}

export interface OwnerAlertEnv {
  CALLMEBOT_PHONE?: string;
  CALLMEBOT_APIKEY?: string;
}

/**
 * Best-effort WhatsApp to the owner via CallMeBot. Resolves in every case (missing config, network
 * failure, timeout, an error answer): it must never affect the order. The URL holds the apikey, so it is never logged.
 */
export async function sendOwnerWhatsApp(text: string, env: OwnerAlertEnv, doFetch: typeof fetch = fetch): Promise<void> {
  const phone = env.CALLMEBOT_PHONE?.trim();
  const apikey = env.CALLMEBOT_APIKEY?.trim();
  if (!phone || !apikey) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const qs = new URLSearchParams({ phone, text, apikey });
    const res = await doFetch(`https://api.callmebot.com/whatsapp.php?${qs.toString()}`, { signal: ctrl.signal });
    // CallMeBot reports most failures as HTTP 200 with a text/HTML body.
    const body = (await res.text()).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (!res.ok || !/queued|sent/i.test(body)) console.error(`ownerAlert: CallMeBot said ${res.status}: ${body.slice(0, 200).split(apikey).join("***")}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`ownerAlert: failed: ${msg.split(apikey).join("***").slice(0, 200)}`);
  } finally {
    clearTimeout(timer);
  }
}

export function sendOwnerAlert(order: Order, env: OwnerAlertEnv, doFetch: typeof fetch = fetch): Promise<void> {
  return sendOwnerWhatsApp(buildOwnerAlert(order), env, doFetch);
}

export const newOrderSubject = (order: Order): string => `New order ${order.id} — ${formatNpr(orderTotal(order), "en")}`;

/** "Customer says they paid": the code is normalised by the caller (letters and digits only). */
export function buildPaymentReportAlert(order: Order, code: string): string {
  const wa = toWhatsAppNumber(order.phone);
  return [
    `💳 ${order.id}: customer says paid`,
    `Code: ${code}`,
    `Amount: ${formatNpr(orderTotal(order), "en")}`,
    `👤 ${cut(oneLine(order.name), 60)}`,
    `📞 ${phoneText(order.phone)}`,
    ...(wa ? [`💬 https://wa.me/${wa}`] : []),
    "Check eSewa, then press Mark paid in admin.",
  ].join("\n");
}

export const paymentReportSubject = (order: Order): string => `Payment reported ${order.id} — ${formatNpr(orderTotal(order), "en")}`;

/** "✅ Paid online": the eSewa gateway confirmed the payment. `refId` may be empty; `test` marks sandbox money. */
export function buildPaidOnlineAlert(order: Order, opts: { refId?: string; test?: boolean } = {}): string {
  const wa = toWhatsAppNumber(order.phone);
  return [
    `✅ Paid online${opts.test ? " (TEST, not real money)" : ""}`,
    `Order: ${order.id}`,
    `Amount: ${formatNpr(orderTotal(order), "en")}`,
    ...(opts.refId ? [`eSewa ref: ${opts.refId}`] : []),
    `👤 ${cut(oneLine(order.name), 60)}`,
    `📞 ${phoneText(order.phone)}`,
    ...(wa ? [`💬 https://wa.me/${wa}`] : []),
  ].join("\n");
}

export const paidOnlineSubject = (order: Order): string => `Paid online ${order.id} — ${formatNpr(orderTotal(order), "en")}`;
