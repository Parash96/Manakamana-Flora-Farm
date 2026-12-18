import "server-only";
import type {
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
