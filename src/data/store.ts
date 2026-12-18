import "server-only";
import type {
  AdminCredentials,
  Lead,
  LeadStatus,
  EsewaPayment,
  Order,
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
  listOrders(): Promise<Order[]>;
  getOrder(id: string): Promise<Order | null>;
  /**
   * Updates payment fields. `esewa` is merged over the stored one. paymentStatus is one-way:
   * once "paid" it is never changed (and a paid order's refId/paidAt are never overwritten).
   */
  setPayment(id: string, patch: { paymentStatus?: PaymentStatus; esewa?: Partial<EsewaPayment> }): Promise<void>;
  setOrderStatus(id: string, status: OrderStatus): Promise<void>;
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
