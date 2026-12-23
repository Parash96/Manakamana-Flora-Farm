import type { Order, PaymentReport } from "@/data/types";
import { isOnlineOrder } from "./paymentState";

export const MAX_REPORTS = 3;

/** Strips ALL whitespace, uppercases; null unless 6-30 letters/digits. Everything stored or sent goes through this. */
export function normalizeEsewaCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9]{6,30}$/.test(code) ? code : null;
}

/** eSewa QR / own-ID orders only: not paid-marked, not cancelled, not a gateway order. */
export function canShowReportBox(order: Order): boolean {
  return order.payment === "eSewa" && !isOnlineOrder(order) && !order.manualPayment && order.status !== "cancelled";
}

export function nextReport(
  prev: PaymentReport | undefined,
  code: string,
  now: Date,
): { report: PaymentReport; alert: boolean } | { error: "limit" } {
  if (prev && prev.code === code) return { report: prev, alert: false };
  if (prev && prev.count >= MAX_REPORTS) return { error: "limit" };
  return { report: { code, reportedAt: now.toISOString(), count: (prev?.count ?? 0) + 1 }, alert: true };
}

export type ApplyReportResult = { order: Order; alert: boolean } | { error: "not-found" | "not-eligible" | "limit" };

/**
 * Pure rule shared by both stores (runs inside the store's atomic update): eligibility, then the 3-report limit.
 * `next` is the order to store (same object when nothing changes). Never touches manualPayment or paymentStatus.
 */
export function applyPaymentReport(o: Order, code: string, now: Date): { next: Order; result: ApplyReportResult } {
  if (!canShowReportBox(o)) return { next: o, result: { error: "not-eligible" } };
  const r = nextReport(o.paymentReport, code, now);
  if ("error" in r) return { next: o, result: r };
  const next = r.alert ? { ...o, paymentReport: r.report } : o;
  return { next, result: { order: next, alert: r.alert } };
}
