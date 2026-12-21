"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getStore } from "@/data/store";
import { BULK_MAX_AMOUNT } from "@/data/bulkPrice";
import { MAX_OPTIONS, MAX_OPTION_LABEL, productSchema, settingsSchema } from "@/data/schemas";
import {
  DELIVERY_LOADS,
  type Lead,
  type LeadStatus,
  type Order,
  type OrderStatus,
  type Product,
  type ProductOption,
} from "@/data/types";
import { attemptLogin, SESSION_COOKIE, SESSION_MAX_AGE_S } from "@/lib/auth";
import { hasAdminSession, requireAdmin } from "@/lib/adminSession";
import { clientIp } from "@/lib/clientIp";
import { leadAlert, orderAlert } from "@/lib/orderMessage";
import { normalizeNepalPhone, toWhatsAppNumber } from "@/lib/phone";
import { restoreOrderStock } from "@/lib/stock";
import { sendTelegram } from "@/lib/telegram";
import type { ActionResult, ProductInput, SettingsInput } from "./_lib/types";
import { revalidateProduct, revalidateSettings, slugify } from "./_lib/revalidate";

// ---------- auth ----------

export async function login(_prev: { error?: string } | undefined, form: FormData): Promise<{ error: string; username?: string }> {
  const h = await headers();
  const ip = clientIp({ headers: h } as unknown as Request);
  const username = String(form.get("username") ?? "");
  const res = await attemptLogin(username, String(form.get("password") ?? ""), ip);
  if (!res.ok) return { error: res.error, username }; // React clears the form after an action: hand the name back
  const jar = await cookies();
  jar.set(SESSION_COOKIE, res.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  redirect("/admin");
}

/** Lets the admin UI tell an expired session from a network error (production strips thrown messages). */
export async function sessionActive(): Promise<boolean> {
  return hasAdminSession();
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}

// ---------- products ----------

export async function toggleStock(id: string, optionKey: string | null, inStock: boolean): Promise<void> {
  await requireAdmin();
  const p = await getStore().setStock(id, optionKey, inStock);
  if (!p) throw new Error("Product not found");
  revalidateProduct([p.slug], p.category);
}

async function uniqueSlug(base: string, selfId?: string): Promise<string> {
  const taken = new Set((await getStore().listProducts()).filter((p) => p.id !== selfId).map((p) => p.slug));
  const root = base || "product";
  let slug = root;
  for (let n = 2; taken.has(slug); n++) slug = `${root}-${n}`;
  return slug;
}

/** Inline price edit from the products list: one size, whole rupees (same rule as the section rates). */
export async function setOptionPrice(
  productId: string,
  optionKey: string,
  price: number,
): Promise<{ ok: true; price: number } | { ok: false; error: string }> {
  await requireAdmin();
  if (typeof price !== "number" || !Number.isInteger(price) || price < 1 || price > BULK_MAX_AMOUNT) {
    return { ok: false, error: `Enter a whole price from Rs. 1 to Rs. ${BULK_MAX_AMOUNT}` };
  }
  const store = getStore();
  const p = await store.getProductById(String(productId));
  if (!p) return { ok: false, error: "That plant no longer exists. Refresh the page." };
  if (!p.options.some((o) => o.key === optionKey)) return { ok: false, error: "That size no longer exists. Refresh the page." };
  // priceIsReference is left as it is, like the bulk change; only saving the full form confirms prices.
  await store.setOptionPrices([{ id: p.id, prices: { [optionKey]: price } }]);
  revalidateProduct([p.slug], p.category);
  return { ok: true, price };
}

/**
 * Turns the submitted size rows into stored options. A key is trusted only when the product already has it
 * (so a renamed size keeps its key and old carts/orders stay valid); every other row gets a fresh key made
 * from its English name, never one that is taken or that a size removed in this same save used to have.
 */
function buildOptions(
  rows: ProductInput["options"] | undefined,
  existing: ProductOption[],
): { ok: true; options: ProductOption[] } | { ok: false; error: string } {
  const list = rows ?? [];
  if (list.length < 1) return { ok: false, error: "Add at least one size" };
  if (list.length > MAX_OPTIONS) return { ok: false, error: `A plant can have at most ${MAX_OPTIONS} sizes` };
  const known = new Set(existing.map((o) => o.key));
  const used = new Set<string>();
  // Existing keys that a submitted row keeps are reserved first so a new row can't take one.
  for (const r of list) if (r.key && known.has(r.key) && !used.has(r.key)) used.add(r.key);
  const taken = new Set([...known, ...used]); // removed keys stay off-limits too
  const seenKept = new Set<string>();
  const options: ProductOption[] = [];
  for (const r of list) {
    const en = String(r.label?.en ?? "").trim();
    const ne = String(r.label?.ne ?? "").trim() || en;
    if (!en) return { ok: false, error: "Every size needs a name" };
    if (en.length > MAX_OPTION_LABEL || ne.length > MAX_OPTION_LABEL) {
      return { ok: false, error: `Size names can be at most ${MAX_OPTION_LABEL} characters` };
    }
    let key: string;
    if (r.key && known.has(r.key) && !seenKept.has(r.key)) {
      key = r.key;
      seenKept.add(key);
    } else {
      const root = slugify(en) || "size";
      key = root;
      for (let n = 2; taken.has(key); n++) key = `${root}-${n}`;
      taken.add(key);
    }
    const load = DELIVERY_LOADS.find((x) => x === r.load);
    options.push({ key, label: { en, ne }, price: Math.round(Number(r.price)), inStock: !!r.inStock, ...(load ? { load } : {}) });
  }
  return { ok: true, options };
}

export async function saveProduct(
  input: ProductInput,
): Promise<{ ok: true; id: string; slug: string; keys: string[] } | { ok: false; error: string }> {
  await requireAdmin();
  const store = getStore();
  const existing = input.id ? await store.getProductById(input.id) : null;
  const slug = await uniqueSlug(slugify(input.slug?.trim() || input.name), existing?.id);

  const built = buildOptions(input.options, existing?.options ?? []);
  if (!built.ok) return built;
  const options = built.options;

  const unpriced = options.find((o) => o.inStock && !(o.price > 0));
  if (unpriced) {
    return { ok: false, error: `${unpriced.label.en} price: enter a price above Rs. 0, or switch that option off` };
  }

  // Saving the form writes the count it was opened with. An order that arrives while the form is open
  // is overwritten by this save (the one stock race left; adjustStock itself is safe).
  const stockQty = input.stockQty ?? null;
  if (stockQty !== null && !(Number.isInteger(stockQty) && stockQty >= 0)) {
    return { ok: false, error: "Stock count must be a whole number, 0 or more (leave it empty to not count)" };
  }

  const now = new Date().toISOString();
  const candidate: Product = {
    id: existing?.id ?? crypto.randomUUID(),
    slug,
    name: input.name.trim(),
    localName: input.localName.trim(),
    scientificName: input.scientificName.trim(),
    category: input.category,
    subcategory: input.category === "seasonal" ? input.subcategory : null,
    shortDescription: input.shortDescription.trim(),
    description: input.description.trim(),
    care: input.care,
    images: (input.images ?? []).filter((i) => i.url),
    options,
    inStock: !!input.inStock,
    stockQty,
    featured: !!input.featured,
    plantOfTheMonth: !!input.plantOfTheMonth,
    sortOrder: existing?.sortOrder ?? (await store.listProducts()).length,
    priceIsReference: false, // saving the form confirms every price it shows
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const parsed = productSchema.safeParse(candidate);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join(".") || "product";
    return { ok: false, error: `${field}: ${issue.message}` };
  }
  const saved = await store.upsertProduct(parsed.data);
  revalidateProduct([existing?.slug ?? saved.slug, saved.slug], saved.category);
  if (existing && existing.category !== saved.category) revalidateProduct([saved.slug], existing.category);
  return { ok: true, id: saved.id, slug: saved.slug, keys: saved.options.map((o) => o.key) };
}

export async function deleteProduct(id: string): Promise<void> {
  await requireAdmin();
  const store = getStore();
  const p = await store.getProductById(id);
  await store.deleteProduct(id);
  if (p) revalidateProduct([p.slug], p.category);
}

// ---------- orders & leads ----------

export async function setOrderStatus(id: string, status: OrderStatus): Promise<void> {
  await requireAdmin();
  const store = getStore();
  await store.setOrderStatus(id, status);
  // Cancelling gives the order's units back to tracked stock, once.
  if (status === "cancelled") {
    const back = await restoreOrderStock(store, id);
    if (back.length > 0) revalidateProduct(back.map((p) => p.slug));
  }
}

export async function setLeadStatus(id: string, status: LeadStatus): Promise<void> {
  await requireAdmin();
  await getStore().setLeadStatus(id, status);
}

// ---------- settings ----------

const SOCIAL_RE = /^https?:\/\/\S+$/i;

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  await requireAdmin();
  const wa = input.whatsapp.trim();
  let whatsapp = "";
  if (wa) {
    const n = toWhatsAppNumber(wa);
    if (!n) return { ok: false, error: "Enter a Nepali mobile number (98XXXXXXXX)" };
    whatsapp = n;
  }
  const phone = input.phone.trim();
  if (phone && !normalizeNepalPhone(phone)) return { ok: false, error: "Enter a valid phone number" };
  const email = input.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address" };
  const social = {
    facebook: input.social.facebook.trim(),
    instagram: input.social.instagram.trim(),
    tiktok: input.social.tiktok.trim(),
  };
  for (const [name, url] of Object.entries(social)) {
    if (url && !SOCIAL_RE.test(url)) return { ok: false, error: `${name}: enter a full link starting with https://` };
  }
  const bothEmpty = (b: { en: string; ne: string }) => !b.en.trim() && !b.ne.trim();
  const parsed = settingsSchema.safeParse({
    whatsapp,
    phone,
    email,
    address: input.address.trim(),
    mapQuery: input.mapQuery.trim(),
    hours: { en: input.hours.en.trim(), ne: input.hours.ne.trim() },
    social,
    faq: input.faq
      .filter((f) => !bothEmpty(f.q) || !bothEmpty(f.a))
      .map((f) => ({ id: crypto.randomUUID(), q: f.q, a: f.a })),
    offer: { enabled: !!input.offer.enabled, text: input.offer.text },
    testimonials: input.testimonials
      .filter((x) => x.name.trim() || !bothEmpty(x.text))
      .map((x) => ({ id: crypto.randomUUID(), name: x.name.trim(), text: x.text })),
    payments: input.payments,
    ...(input.delivery ? { delivery: input.delivery } : {}),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await getStore().saveSettings(parsed.data);
  revalidateSettings();
  return { ok: true };
}

// ---------- telegram ----------

export async function sendTestAlert(): Promise<ActionResult> {
  await requireAdmin();
  const res = await sendTelegram("✅ Test alert from Plant House Manakamana Nursery admin");
  return res.ok
    ? { ok: true }
    : { ok: false, error: "Telegram did not accept the message. Check TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID." };
}

export async function retryTelegram(): Promise<{ ok: true; sent: number; failed: number }> {
  await requireAdmin();
  const store = getStore();
  const base = process.env.SITE_URL?.replace(/\/$/, "");
  const adminUrl = base ? `${base}/admin` : undefined;
  const [orders, leads] = await Promise.all([store.listOrders(), store.listLeads()]);
  let sent = 0;
  let failed = 0;
  const run = async (kind: "order" | "lead", id: string, text: string) => {
    const res = await sendTelegram(text);
    if (res.ok) {
      await store.markTelegram(kind, id, true);
      sent++;
    } else failed++;
  };
  for (const o of orders.filter((o: Order) => !o.telegramSent)) {
    await run("order", o.id, orderAlert(o, adminUrl && `${adminUrl}/orders`));
  }
  for (const l of leads.filter((l: Lead) => !l.telegramSent)) {
    const productName = l.productId ? (await store.getProductById(l.productId))?.name : undefined;
    await run("lead", l.id, leadAlert({ ...l, productName }, adminUrl && `${adminUrl}/leads`));
  }
  return { ok: true, sent, failed };
}
