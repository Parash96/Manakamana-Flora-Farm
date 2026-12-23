import "server-only";
import type { ApplyReportResult } from "@/lib/paymentReport";
import type {
  AdminCredentials,
  Customer,
  CustomerTokenPurpose,
  Lead,
  LeadStatus,
  EsewaPayment,
  Order,
  OrderRange,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductFilter,
  Settings,
} from "./types";

export interface DataStore {
  listProducts(filter?: ProductFilter): Promise<Product[]>;
  getProduct(slug: string): Promise<Product | null>;
  getProductById(id: string): Promise<Product | null>;
  upsertProduct(p: Product): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
  /** optionKey null = whole-plant `inStock`. Returns the updated product or null if not found. */
  setStock(id: string, optionKey: string | null, inStock: boolean): Promise<Product | null>;

  createOrder(o: Omit<Order, "id" | "createdAt">, now: Date): Promise<Order>;
  /** Newest first. `range` limits by created time (from inclusive, to exclusive). */
  listOrders(range?: OrderRange): Promise<Order[]>;
  getOrder(id: string): Promise<Order | null>;
  /**
   * Updates payment fields. `esewa` is merged over the stored one. paymentStatus is one-way:
   * Resolves true only when THIS call moved the order from not-paid to paid (so callers can alert exactly once).
   * once "paid" it is never changed (and a paid order's refId/paidAt are never overwritten).
   */
  setPayment(id: string, patch: { paymentStatus?: PaymentStatus; esewa?: Partial<EsewaPayment> }): Promise<boolean>;
  setOrderStatus(id: string, status: OrderStatus): Promise<void>;
  /**
   * The owner's paid mark (`manualPayment`), separate from the gateway's paymentStatus. paid=true records `at` (the first mark
   * wins; a cancelled order is not marked); paid=false clears it. A gateway-confirmed payment is never changed. Gateway fields
   * are never touched. Resolves to the order as stored afterwards, or null when it does not exist.
   */
  setManualPayment(id: string, paid: boolean, at: Date): Promise<Order | null>;
  /**
   * The customer's "I've paid" report, applied atomically (eligibility, 3-report limit and storage in one compare-and-set).
   * `alert` is true only when THIS call stored a new code. Never changes manualPayment or paymentStatus.
   */
  applyPaymentReport(id: string, code: string, now: Date): Promise<ApplyReportResult>;
  // ---- admin panel: stock, bulk rates, seen orders
  /**
   * Adds `delta` to a tracked stockQty, never below 0; `applied` is the change that really happened (0 when not tracked or already at the floor).
   * Unlike a read-modify-upsert of the whole product, concurrent order decrements cannot lose each
   * other's writes (Supabase: compare-and-set on the count, retried). Returns the product or null.
   */
  adjustStock(id: string, delta: number): Promise<{ product: Product; applied: number } | null>;
  /**
   * Sets option prices on products and nothing else: each product is re-read and only the named
   * options' prices change (Supabase: compare-and-set per row, retried), so a stock decrement or an
   * admin edit that lands after the plan was made is never overwritten. Unknown ids/options are skipped.
   */
  setOptionPrices(changes: { id: string; prices: Record<string, number> }[]): Promise<void>;
  /** Records what an order actually took from tracked stock (only while none is recorded yet). */
  setStockTaken(id: string, taken: { productId: string; qty: number }[]): Promise<void>;
  /** Sets seenAt to `at` unless the order already has one (first open wins). */
  markOrderSeen(id: string, at: Date): Promise<void>;
  /** Claims the one-time right to put a cancelled order's units back into stock. true = you got it. */
  claimStockReturn(id: string): Promise<boolean>;
  markTelegram(kind: "order" | "lead", id: string, sent: boolean): Promise<void>;

  createLead(l: Omit<Lead, "id" | "createdAt">, now?: Date): Promise<Lead>;
  listLeads(): Promise<Lead[]>;
  setLeadStatus(id: string, status: LeadStatus): Promise<void>;

  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;

  /** Rate limit. true = allowed (and counted), false = denied. */
  hit(bucket: string, limit: number, windowMs: number, now: Date): Promise<boolean>;

  // ---- admin account (server-only) ----
  /** null = no record yet (callers fall back to env). Throws on any real storage error (fail closed). */
  getAdminCredentials(): Promise<AdminCredentials | null>;
  /** Unconditional write (seeding and tests). Normal code uses createAdminCredentials / updateAdminCredentials. */
  saveAdminCredentials(c: AdminCredentials): Promise<void>;
  /** Insert only if no record exists (env bootstrap). true = inserted. */
  createAdminCredentials(seed: AdminCredentials): Promise<boolean>;
  /**
   * Compare-and-set on the write counter: writes `next` (with rev bumped) only if the stored record still has
   * `rev === expectedRev`. A concurrent reset or password change makes this return false instead of being undone.
   */
  updateAdminCredentials(expectedRev: number, next: AdminCredentials): Promise<boolean>;
  /**
   * Atomic compare-and-set. Only if the stored resetTokenHash equals `tokenHash` (constant-time) and
   * resetExpiresAt is after `now`: set the new password hash, bump `sv`, clear the token, return true.
   * Otherwise change nothing and return false. A token can therefore be used at most once.
   */
  consumeResetToken(tokenHash: string, newPasswordHash: string, now: Date): Promise<boolean>;

  // ---- customer accounts (server-only) ----
  /** Insert a new customer. false = that email (or Google id) is already registered. */
  createCustomer(c: Customer): Promise<boolean>;
  getCustomerById(id: string): Promise<Customer | null>;
  /** `email` must already be normalised (lower-case). */
  getCustomerByEmail(email: string): Promise<Customer | null>;
  getCustomerByGoogleSub(sub: string): Promise<Customer | null>;
  /** Newest first. */
  listCustomers(): Promise<Customer[]>;
  /** Compare-and-set on `rev`: writes `next` (rev bumped) only if the stored record still has `expectedRev`. */
  updateCustomer(expectedRev: number, next: Customer): Promise<boolean>;
  /** Stores a verify/reset token by its SHA-256 (never the token). */
  createCustomerToken(t: { hash: string; customerId: string; purpose: CustomerTokenPurpose; expiresAt: Date }): Promise<void>;
  /** Atomically deletes the token if it matches `purpose` and is not expired. Returns its customer id, else null: a token works once. */
  consumeCustomerToken(hash: string, purpose: CustomerTokenPurpose, now: Date): Promise<string | null>;
  /** True while the token exists, matches `purpose` and has not expired (does not consume it). */
  customerTokenValid(hash: string, purpose: CustomerTokenPurpose, now: Date): Promise<boolean>;
  deleteCustomerTokens(customerId: string, purpose: CustomerTokenPurpose): Promise<void>;
  /** The customer's orders, newest first. */
  listOrdersForCustomer(customerId: string): Promise<Order[]>;
  /** Orders whose email (case-insensitive) equals `email` and that belong to no account yet. */
  listUnlinkedOrdersByEmail(email: string): Promise<Order[]>;
  /**
   * Links an order to `customerId` only while it has no customer. true = it now belongs to this customer
   * (linked now or already); false = missing or linked to someone else. Written through the order CAS.
   */
  linkOrder(orderId: string, customerId: string): Promise<boolean>;
}

import { LocalStore } from "./localStore";
import { createSupabaseStore } from "./supabaseStore";

export { defaultSettings } from "./helpers";

// Held on globalThis so separate Next module instances (routes, actions) share one store/queue.
const g = globalThis as unknown as { __mffStore?: DataStore };

/** Server-only. DATA_STORE=local|supabase (default local). */
export function getStore(): DataStore {
  if (!g.__mffStore) {
    const host = process.env.VERCEL ? "Vercel" : globalThis.navigator?.userAgent === "Cloudflare-Workers" ? "Cloudflare" : null;
    if (host && process.env.DATA_STORE !== "supabase") {
      throw new Error(`DATA_STORE=supabase is required on ${host} (the local store would lose every order). Set it in the project's environment variables.`);
    }
    g.__mffStore = process.env.DATA_STORE === "supabase" ? createSupabaseStore() : new LocalStore();
  }
  return g.__mffStore;
}

/** Test-only: inject (or clear with undefined) the shared store. */
export function __setStoreForTests(store: DataStore | undefined): void {
  g.__mffStore = store;
}
