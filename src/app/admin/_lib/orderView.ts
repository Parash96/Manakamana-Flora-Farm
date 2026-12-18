import { nepalDateKey, nextNepalMidnight } from "@/lib/orderId";
import type { Order } from "@/data/types";
import { derivePayment, isOpenOrder, isPaymentPending } from "@/lib/paymentState";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Recent orders" cover the last 7 days. */
export const RECENT_DAYS = 7;
/** Order history reaches back at most a month. The cap lives here, not in the UI. */
export const HISTORY_MAX_DAYS = 30;

export const HISTORY_RANGES = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number]["key"];

/** Anything that is not a known range falls back to 7 days, so a hand-edited URL can never ask for more than a month. */
export function parseHistoryRange(raw: string | string[] | undefined): HistoryRange {
  return HISTORY_RANGES.some((r) => r.key === raw) ? (raw as HistoryRange) : "7d";
}

/** Start of the window (inclusive). "today" begins at the last Nepal midnight. */
export function rangeStart(range: HistoryRange, now: Date): Date {
  if (range === "today") return new Date(nextNepalMidnight(now).getTime() - DAY_MS);
  return new Date(now.getTime() - (range === "7d" ? RECENT_DAYS : HISTORY_MAX_DAYS) * DAY_MS);
}

/** Never opened by the owner and still waiting for action. Opening it (seenAt) or moving it on ends "New". */
export function isUnseen(o: Pick<Order, "seenAt" | "status">): boolean {
  return !o.seenAt && o.status === "new";
}

export function unseenCount(orders: Pick<Order, "seenAt" | "status">[]): number {
  return orders.filter(isUnseen).length;
}

export const byNewest = (a: Order, b: Order) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

/** Orders created within the last 7 days, newest first. */
export function recentOrders(orders: Order[], now: Date): Order[] {
  const from = now.getTime() - RECENT_DAYS * DAY_MS;
  return orders.filter((o) => Date.parse(o.createdAt) >= from).sort(byNewest);
}

/** Orders from `range` ago until now, newest first. */
export function historyOrders(orders: Order[], range: HistoryRange, now: Date): Order[] {
  const from = rangeStart(range, now).getTime();
  return orders.filter((o) => Date.parse(o.createdAt) >= from).sort(byNewest);
}

export interface DayGroup {
  /** YYYYMMDD in Nepal time. */
  key: string;
  label: string;
  orders: Order[];
}

/** "Sun, 13 Dec 2026" for a YYYYMMDD key. */
export function dayLabel(key: string): string {
  const d = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(4, 6)) - 1, Number(key.slice(6, 8))));
  return d.toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** Groups newest-first orders by their Nepal calendar day, keeping order. */
export function groupByNepalDay(orders: Order[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const o of orders) {
    const key = nepalDateKey(new Date(o.createdAt));
    const last = groups[groups.length - 1];
    if (last?.key === key) last.orders.push(o);
    else groups.push({ key, label: dayLabel(key), orders: [o] });
  }
  return groups;
}

export const PAY_FILTERS = [
  { key: "all", label: "All" },
  { key: "paid", label: "Paid" },
  { key: "pending", label: "Payment pending" },
] as const;
export type PayFilter = (typeof PAY_FILTERS)[number]["key"];

/** Unknown values mean "all", so a hand-edited URL never hides orders by accident. */
export function parsePayFilter(raw: string | string[] | undefined): PayFilter {
  return raw === "paid" || raw === "pending" ? raw : "all";
}

/** Paid = confirmed by a gateway or marked by the owner. Pending = not paid yet (awaiting and failed online payments too); cancelled never counts as pending. */
export function filterByPayment<T extends Order>(orders: T[], filter: PayFilter): T[] {
  if (filter === "all") return orders;
  return orders.filter((o) => {
    const s = derivePayment(o);
    return filter === "paid" ? s.state === "paid" : isPaymentPending(s);
  });
}

/** Payment pending among open (new or confirmed) orders: the dashboard number. */
export function pendingPaymentCount(orders: Order[]): number {
  return orders.filter((o) => isOpenOrder(o) && isPaymentPending(derivePayment(o))).length;
}
