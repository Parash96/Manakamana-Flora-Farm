import { timingSafeEqual } from "node:crypto";
import type { AdminCredentials, EsewaPayment, KhaltiPayment, Order, PaymentStatus, Product, ProductFilter, Settings } from "./types";
import { MAP_QUERY_FALLBACK, siteFallback } from "../config/site.ts";
import { plantInStock } from "./stock.ts";
import { defaultManualPayments } from "../lib/paymentMode.ts";

export function defaultSettings(): Settings {
  return {
    whatsapp: siteFallback.whatsapp,
    phone: siteFallback.phone,
    email: siteFallback.email,
    address: siteFallback.location,
    mapQuery: siteFallback.mapUrl || MAP_QUERY_FALLBACK,
    hours: { en: siteFallback.hours, ne: siteFallback.hours },
    social: {
      facebook: siteFallback.facebook,
      instagram: siteFallback.instagram,
      tiktok: siteFallback.tiktok,
    },
    faq: [],
    offer: { enabled: false, text: { en: "", ne: "" } },
    testimonials: [],
    payments: defaultManualPayments(),
  };
}

export function matchesFilter(p: Product, f: ProductFilter = {}): boolean {
  if (f.category && p.category !== f.category) return false;
  if (f.subcategory && p.subcategory !== f.subcategory) return false;
  if (f.featured !== undefined && p.featured !== f.featured) return false;
  if (f.inStock !== undefined && plantInStock(p) !== f.inStock) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    const hay = `${p.name} ${p.localName} ${p.scientificName}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function sortProducts(list: Product[]): Product[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export function applyStock(p: Product, optionKey: string | null, inStock: boolean): Product {
  const updatedAt = new Date().toISOString();
  if (optionKey === null) return { ...p, inStock, updatedAt };
  return {
    ...p,
    options: p.options.map((o) => (o.key === optionKey ? { ...o, inStock } : o)),
    updatedAt,
  };
}

/** Pure merge for setPayment, shared by both stores. "paid" is final; esewa is merged shallowly. */
export function applyPayment(
  o: Order,
  patch: { paymentStatus?: PaymentStatus; esewa?: Partial<EsewaPayment>; khalti?: Partial<KhaltiPayment> },
): Order {
  const paid = o.paymentStatus === "paid";
  const next: Order = { ...o };
  if (patch.paymentStatus && !paid) next.paymentStatus = patch.paymentStatus;
  if (patch.esewa) {
    const cur = o.esewa;
    const merged = { ...(cur ?? { env: "test" as const, uuids: [], attempts: 0 }), ...patch.esewa };
    if (cur) {
      // Never lose an issued uuid to a stale write, and never rewrite a settled payment.
      merged.uuids = [...new Set([...cur.uuids, ...(patch.esewa.uuids ?? [])])];
      merged.attempts = Math.max(cur.attempts, patch.esewa.attempts ?? 0);
      if (paid) {
        merged.refId = cur.refId;
        merged.paidAt = cur.paidAt;
      }
    }
    next.esewa = merged as EsewaPayment;
  }
  if (patch.khalti) {
    const cur = o.khalti;
    const merged = { ...(cur ?? { env: "test" as const, pidxs: [], attempts: 0 }), ...patch.khalti };
    if (cur) {
      // Same rules as eSewa: issued ids only accumulate, attempts only grow, a settled payment is never rewritten.
      merged.pidxs = [...new Set([...cur.pidxs, ...(patch.khalti.pidxs ?? [])])];
      merged.attempts = Math.max(cur.attempts, patch.khalti.attempts ?? 0);
      merged.refunded = cur.refunded || patch.khalti.refunded || undefined;
      if (paid) {
        merged.transactionId = cur.transactionId;
        merged.paidAt = cur.paidAt;
      }
    }
    if (merged.refunded === undefined) delete merged.refunded;
    next.khalti = merged as KhaltiPayment;
  }
  return next;
}

/**
 * Pure rule for the owner's paid mark, shared by both stores. Gateway-confirmed payments are never touched
 * (neither marked nor undone), a cancelled order cannot be marked, marking twice keeps the first time.
 * Returns the same object when nothing changes. Gateway fields are never read or written here.
 */
export function applyManualPayment(o: Order, paid: boolean, at: Date): Order {
  if (o.paymentStatus === "paid") return o;
  if (paid) {
    if (o.manualPayment || o.status === "cancelled") return o;
    return { ...o, manualPayment: { paidAt: at.toISOString(), by: "owner" } };
  }
  if (!o.manualPayment) return o;
  const { manualPayment: _drop, ...rest } = o;
  void _drop;
  return rest;
}

/** New product with a tracked stock count moved by `delta` (never below 0); the same object when nothing changes. */
export function applyStockDelta(p: Product, delta: number): Product {
  if (p.stockQty == null) return p;
  const stockQty = Math.max(0, p.stockQty + Math.trunc(delta));
  if (stockQty === p.stockQty) return p;
  return { ...p, stockQty, updatedAt: new Date().toISOString() };
}

/** Product with the given option prices set (other options and every other field untouched); same object when nothing changes. */
export function applyOptionPrices(p: Product, prices: Record<string, number>): Product {
  let changed = false;
  const options = p.options.map((o) => {
    const next = prices[o.key];
    if (next === undefined || next === o.price) return o;
    changed = true;
    return { ...o, price: next };
  });
  return changed ? { ...p, options, updatedAt: new Date().toISOString() } : p;
}

/** Constant-time hash compare plus a server-side expiry check. */
export function tokenMatches(c: AdminCredentials, tokenHash: string, now: Date): boolean {
  if (!c.resetTokenHash || !c.resetExpiresAt) return false;
  const a = Buffer.from(c.resetTokenHash);
  const b = Buffer.from(tokenHash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  return new Date(c.resetExpiresAt).getTime() > now.getTime();
}

export const revOf = (c: AdminCredentials) => c.rev ?? 0;

/** Migration 0002 has not been run: the admin_credentials table does not exist yet. */
export class AdminStorageMissing extends Error {
  constructor() {
    super("Account storage isn't set up yet: run Supabase migration 0002");
    this.name = "AdminStorageMissing";
  }
}
