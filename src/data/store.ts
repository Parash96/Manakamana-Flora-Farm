import type {
  Lead,
  LeadStatus,
  Order,
  OrderStatus,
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

let singleton: DataStore | undefined;

/** Server-only. DATA_STORE=local|supabase (default local). */
export function getStore(): DataStore {
  if (!singleton) {
    singleton = process.env.DATA_STORE === "supabase" ? createSupabaseStore() : new LocalStore();
  }
  return singleton;
}
