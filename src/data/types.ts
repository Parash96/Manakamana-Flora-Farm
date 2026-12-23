import type { Lang } from "@/i18n/t";

export type Bilingual = { en: string; ne: string };

export const CATEGORIES = ["perennials", "seasonal", "indoor", "fruit", "supplies"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Subcategory = "winter" | "summer";

export const PLANT_OPTION_KEYS = ["pot-small", "pot-big", "bag-small", "bag-big-7in"] as const;
export type PlantOptionKey = (typeof PLANT_OPTION_KEYS)[number];

/** The four fixed plant options with their EN/NE labels, in display order. */
export const PLANT_OPTIONS: ReadonlyArray<{ key: PlantOptionKey; label: Bilingual }> = [
  { key: "pot-small", label: { en: "Small pot", ne: "सानो गमला" } },
  { key: "pot-big", label: { en: "Big pot", ne: "ठूलो गमला" } },
  { key: "bag-small", label: { en: "Small grow bag", ne: "सानो प्लास्टिक झोला" } },
  { key: "bag-big-7in", label: { en: "Big grow bag (7 inch)", ne: "ठूलो प्लास्टिक झोला (७ इन्च)" } },
];

export interface ProductOption {
  key: string;
  label: Bilingual;
  price: number;
  inStock: boolean;
  /** How this option counts toward the bike/car decision (orders v2). Unset = default for the option key, else "none". */
  load?: DeliveryLoad;
}

/** Delivery load tag: "heavy" forces a car; "pot" counts toward the >4 pots rule; "small" toward the >10 small items rule. */
export type DeliveryLoad = "heavy" | "pot" | "small" | "none";
export const DELIVERY_LOADS = ["heavy", "pot", "small", "none"] as const;

export interface ProductImage {
  url: string;
  alt: string;
  credit?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  localName: string;
  scientificName: string;
  category: Category;
  subcategory: Subcategory | null;
  shortDescription: string;
  description: string;
  care: { sunlight: string; water: string; season: string; height: string };
  images: ProductImage[];
  options: ProductOption[];
  inStock: boolean;
  /**
   * Units on hand for the whole plant (all sizes together). undefined/null = not tracked.
   * Tracked 0 counts as out of stock on the shop, whatever `inStock` says.
   */
  stockQty?: number | null;
  featured: boolean;
  plantOfTheMonth: boolean;
  sortOrder: number;
  priceIsReference: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Areas the checkout offers today. */
export const CHECKOUT_AREAS = ["Pokhara", "Kaski", "Other"] as const;
/** Valid on orders placed before the move to Pokhara; kept so they still load and render. */
export const LEGACY_ORDER_AREAS = ["Kathmandu", "Lalitpur", "Bhaktapur"] as const;
export const ORDER_AREAS = [...CHECKOUT_AREAS, ...LEGACY_ORDER_AREAS] as const;
export type OrderArea = (typeof ORDER_AREAS)[number];
/** What the checkout offers today. */
export const CHECKOUT_PAYMENT_METHODS = ["Cash on Delivery", "eSewa"] as const;
/** Legacy orders only: Bank Transfer and Khalti were removed from checkout, but an order saved with either must still load and render. */
export const LEGACY_PAYMENT_METHODS = ["Bank Transfer", "Khalti"] as const;
export const PAYMENT_METHODS = [...CHECKOUT_PAYMENT_METHODS, ...LEGACY_PAYMENT_METHODS] as const;
export type CheckoutPaymentMethod = (typeof CHECKOUT_PAYMENT_METHODS)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type OrderStatus = "new" | "confirmed" | "delivered" | "cancelled";

export type PaymentReport = { code: string; reportedAt: string; count: number };

export interface OrderItem {
  productId: string;
  name: string;
  optionKey: string;
  optionLabel: string;
  unitPrice: number;
  qty: number;
  lineTotal: number;
}

export type PaymentStatus = "pending" | "paid" | "failed";

/** eSewa ePay v2 payment state. `uuids` are every transaction_uuid we issued for the order. */
export interface EsewaPayment {
  env: "test" | "live";
  uuids: string[];
  attempts: number;
  refId?: string;
  paidAt?: string;
}

/** Legacy orders only (Khalti was removed): read-only, never written. Khalti ePayment (KPG-2) state. `pidxs` are every payment id we issued for the order. */
export interface KhaltiPayment {
  env: "test" | "live";
  pidxs: string[];
  attempts: number;
  transactionId?: string;
  paidAt?: string;
  /** Khalti reported a refund after we recorded the payment. One-way; "paid" itself stays final. */
  refunded?: boolean;
}

export interface ManualPayment {
  paidAt: string;
  by: "owner";
}

export interface Order {
  id: string;
  name: string;
  phone: string;
  email?: string;
  /** The logged-in customer who placed (or later claimed) the order. Set server-side from the session, never from the request body. */
  customerId?: string;
  address: string;
  area: OrderArea;
  deliveryDate: string;
  payment: PaymentMethod;
  notes?: string;
  items: OrderItem[];
  subtotal: number;
  delivery: "by-distance";
  /** Server-computed delivery charge (orders v2). Absent on older orders. */
  deliveryQuote?: DeliveryQuote;
  status: OrderStatus;
  telegramSent: boolean;
  createdAt: string;
  lang: Lang;
  /** Only set for online-payment methods (eSewa). Moves pending -> paid only; "paid" is final. */
  paymentStatus?: PaymentStatus;
  esewa?: EsewaPayment;
  /** Legacy orders only: old Khalti gateway data, read-only. */
  khalti?: KhaltiPayment;
  /**
   * The owner marked this order paid in admin (cash at the door, bank transfer checked, ...). Separate from
   * paymentStatus, which only gateways move and which is final; this one can be undone. Unset = not marked.
   */
  manualPayment?: ManualPayment;
  /** What the customer typed after paying to the owner's own eSewa ID/QR. A claim only: never changes paid state. */
  paymentReport?: PaymentReport;
  /** When the owner first opened this order in admin (ISO). Unset = never opened. */
  seenAt?: string;
  /** Set once the order's units went back into tracked stock (cancel), so it never happens twice. */
  stockReturned?: boolean;
  /** Units actually taken out of tracked stock for this order (0-qty lines are left out). Cancel restores exactly this. */
  stockTaken?: { productId: string; qty: number }[];
}

export type LeadStatus = "new" | "handled";

export interface TranscriptLine {
  role: "user" | "bot";
  text: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  productId?: string;
  topic: string;
  question: string;
  transcript: TranscriptLine[];
  status: LeadStatus;
  telegramSent: boolean;
  createdAt: string;
  lang: Lang;
}

export interface FaqEntry {
  id: string;
  q: Bilingual;
  a: Bilingual;
}

export interface Testimonial {
  id: string;
  name: string;
  text: Bilingual;
}

export interface Settings {
  whatsapp: string;
  phone: string;
  email: string;
  address: string;
  mapQuery: string;
  hours: Bilingual;
  social: { facebook: string; instagram: string; tiktok: string };
  faq: FaqEntry[];
  offer: { enabled: boolean; text: Bilingual };
  testimonials: Testimonial[];
  /** Owner-entered details for paying in by hand (bank / mobile banking QR / personal eSewa). Public: customers see them. */
  payments: ManualPayments;
  /** Delivery rates per vehicle (orders v2). Read through withDeliveryDefaults(). */
  delivery?: DeliveryRates;
}

export type Vehicle = "bike" | "car";
export interface DeliveryQuote {
  fee: number;
  vehicle: Vehicle;
  /** Human-readable reason, e.g. "Car: 2 big pots" or "Bike". */
  reason: string;
  distanceKm: number;
  lat: number;
  lng: number;
  /** true = road distance from the routing service; false = straight-line fallback. */
  routed: boolean;
}
export interface DeliveryRate { base: number; perKm: number }
export interface DeliveryRates { bike: DeliveryRate; car: DeliveryRate }

/** Hidden unless `show` is on AND the key field (account number / wallet id) is filled. */
export interface BankDetails {
  show: boolean;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  /** Upload URL of a QR image (our own uploads only); "" = none. */
  qrUrl: string;
}
export interface WalletDetails {
  show: boolean;
  /** eSewa ID (usually a mobile number). */
  id: string;
  name: string;
  qrUrl: string;
}
export interface ManualPayments {
  bank: BankDetails;
  esewa: WalletDetails;
}

export interface ProductFilter {
  category?: Category;
  subcategory?: Subcategory;
  featured?: boolean;
  inStock?: boolean;
  q?: string;
}

/** Order list window by created time: `from` inclusive, `to` exclusive. */
export interface OrderRange {
  from?: Date;
  to?: Date;
}

/** The single admin account. Server-only: never part of Settings (which public pages read). */
export interface AdminCredentials {
  username: string;
  email: string;
  /** `scrypt$salt$hash` */
  passwordHash: string;
  /** Session version: bumping it invalidates every signed cookie. */
  sv: number;
  /** Write counter for compare-and-set: every store write bumps it. Absent = 0. */
  rev?: number;
  /** SHA-256 hex of the pending reset token (the token itself is never stored). */
  resetTokenHash?: string;
  /** ISO time after which the pending reset token is dead. */
  resetExpiresAt?: string;
}

/**
 * A customer account (server-only; the email is the username). `email` is stored lower-cased and is unique.
 * Supabase keeps `email` and `googleSub` in real columns (unique), the rest in `data`.
 */
export interface Customer {
  id: string;
  /** Normalised: trimmed, lower-cased. */
  email: string;
  name: string;
  phone: string;
  /** `scrypt$...`; absent for a Google-only account. */
  passwordHash?: string;
  /** Google account id (`sub`), once Google sign-in was used. */
  googleSub?: string;
  /** The inbox was proven (verify link, reset link or Google). Gates auto-linking of past orders. */
  verified: boolean;
  /** Session version: bumping it invalidates every signed cookie of this customer. */
  sv: number;
  /** Write counter for compare-and-set. Absent = 0. */
  rev?: number;
  createdAt: string;
}

export type CustomerTokenPurpose = "verify" | "reset";
