"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getStore } from "@/data/store";
import { productSchema, settingsSchema } from "@/data/schemas";
import {
  PLANT_OPTIONS,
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

const STANDARD_OPTION: ProductOption = {
  key: "standard",
  label: { en: "Standard", ne: "सामान्य" },
  price: 0,
  inStock: true,
};

async function uniqueSlug(base: string, selfId?: string): Promise<string> {
  const taken = new Set((await getStore().listProducts()).filter((p) => p.id !== selfId).map((p) => p.slug));
  const root = base || "product";
  let slug = root;
  for (let n = 2; taken.has(slug); n++) slug = `${root}-${n}`;
  return slug;
}

export async function saveProduct(
  input: ProductInput,
): Promise<{ ok: true; id: string; slug: string } | { ok: false; error: string }> {
  await requireAdmin();
  const store = getStore();
  const existing = input.id ? await store.getProductById(input.id) : null;
  const slug = await uniqueSlug(slugify(input.slug?.trim() || input.name), existing?.id);

  // Option labels are fixed; the owner only edits price and stock.
  const wasSupplies = existing?.category === "supplies";
  const keepOptions = existing && wasSupplies === (input.category === "supplies");
  const template: ProductOption[] = keepOptions
    ? existing.options
    : input.category === "supplies"
      ? [STANDARD_OPTION]
      : PLANT_OPTIONS.map((o) => ({ key: o.key, label: o.label, price: 0, inStock: true }));
  const submitted = new Map((input.options ?? []).map((o) => [o.key, o]));
  const options: ProductOption[] = template.map((t) => {
    const s = submitted.get(t.key);
    return s ? { ...t, price: Math.round(Number(s.price)), inStock: !!s.inStock } : t;
  });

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
  return { ok: true, id: saved.id, slug: saved.slug };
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
