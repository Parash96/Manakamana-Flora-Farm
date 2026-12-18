import type { ManualPayments, Order, PaymentMethod } from "@/data/types";
import { isOwnUploadUrl } from "./uploadUrl.ts";

/**
 * One rule for "online or by hand". An eSewa / Khalti order is ONLINE only when it carries gateway
 * data or a payment status (saved while the gateway was configured); otherwise it is MANUAL: the
 * customer pays to the owner's own ID / QR and the owner marks it paid. Never decide this by method alone.
 */
export function isOnlineOrder(o: Pick<Order, "paymentStatus" | "esewa" | "khalti">): boolean {
  return !!(o.paymentStatus || o.esewa || o.khalti);
}

/** All hidden and empty: what a settings row saved before this feature gets. */
export function defaultManualPayments(): ManualPayments {
  const wallet = () => ({ show: false, id: "", name: "", qrUrl: "" });
  return {
    bank: { show: false, bankName: "", accountName: "", accountNumber: "", branch: "", qrUrl: "" },
    esewa: wallet(),
    khalti: wallet(),
  };
}

/** Fills any missing block/field of stored settings, so an older row never crashes a page. */
export function withPaymentDefaults(p: Partial<ManualPayments> | undefined): ManualPayments {
  const d = defaultManualPayments();
  return { bank: { ...d.bank, ...p?.bank }, esewa: { ...d.esewa, ...p?.esewa }, khalti: { ...d.khalti, ...p?.khalti } };
}

export interface ManualPay {
  method: "Bank Transfer" | "eSewa" | "Khalti";
  /** Label/value rows, in display order. `copy` rows get a copy button. */
  rows: Array<{ key: "bankName" | "accountName" | "accountNumber" | "branch" | "id"; value: string; copy?: boolean }>;
  qrUrl?: string;
}

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const ownQr = (v: unknown) => (clean(v) && isOwnUploadUrl(clean(v)) ? clean(v) : undefined);

/** The block to show for a method, or null (hidden, or the key field is empty) -> fall back to "we'll send details". */
export function manualPayFor(method: PaymentMethod, p: Partial<ManualPayments> | undefined): ManualPay | null {
  if (method === "Bank Transfer") {
    const b = p?.bank;
    if (!b?.show || !clean(b.accountNumber)) return null;
    const rows: ManualPay["rows"] = [];
    if (clean(b.bankName)) rows.push({ key: "bankName", value: clean(b.bankName) });
    if (clean(b.accountName)) rows.push({ key: "accountName", value: clean(b.accountName) });
    rows.push({ key: "accountNumber", value: clean(b.accountNumber), copy: true });
    if (clean(b.branch)) rows.push({ key: "branch", value: clean(b.branch) });
    const qrUrl = ownQr(b.qrUrl);
    return { method, rows, ...(qrUrl ? { qrUrl } : {}) };
  }
  if (method === "eSewa" || method === "Khalti") {
    const w = method === "eSewa" ? p?.esewa : p?.khalti;
    if (!w?.show || !clean(w.id)) return null;
    const rows: ManualPay["rows"] = [{ key: "id", value: clean(w.id), copy: true }];
    if (clean(w.name)) rows.push({ key: "accountName", value: clean(w.name) });
    const qrUrl = ownQr(w.qrUrl);
    return { method, rows, ...(qrUrl ? { qrUrl } : {}) };
  }
  return null;
}

export type PayMode = "cod" | "online" | "manual" | "whatsapp";

/** What the checkout tells the customer about each method. Booleans only: no keys ever reach the browser. */
export function checkoutModes(online: { esewa: boolean; khalti: boolean }, p: Partial<ManualPayments> | undefined): Record<PaymentMethod, PayMode> {
  const wallet = (m: "eSewa" | "Khalti", on: boolean): PayMode => (on ? "online" : manualPayFor(m, p) ? "manual" : "whatsapp");
  return {
    "Cash on Delivery": "cod",
    eSewa: wallet("eSewa", online.esewa),
    Khalti: wallet("Khalti", online.khalti),
    "Bank Transfer": manualPayFor("Bank Transfer", p) ? "manual" : "whatsapp",
  };
}
