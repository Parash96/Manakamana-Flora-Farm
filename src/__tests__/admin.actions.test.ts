// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { setupStore } from "./api.helpers";
import { makeProduct } from "./fixtures";
import type { ProductInput } from "@/app/admin/_lib/types";

const jar = new Map<string, string>();
const deleted: string[] = [];
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    set: (n: string, v: string) => void jar.set(n, v),
    delete: (n: string) => void (jar.delete(n), deleted.push(n)),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "9.9.9.9" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

import { revalidatePath } from "next/cache";
import { sendTelegram } from "@/lib/telegram";
import * as actions from "@/app/admin/actions";

const reval = vi.mocked(revalidatePath);
const tg = vi.mocked(sendTelegram);
let ctx: Awaited<ReturnType<typeof setupStore>>;

const signIn = async () => void jar.set(SESSION_COOKIE, await createSession());

beforeEach(async () => {
  ctx = await setupStore();
  jar.clear();
  deleted.length = 0;
  reval.mockReset();
  tg.mockReset();
  tg.mockResolvedValue({ ok: true });
  process.env.SESSION_SECRET = "s".repeat(40);
  process.env.ADMIN_PASSWORD_HASH = hashPassword("pw");
});
afterEach(async () => {
  delete process.env.SESSION_SECRET;
  delete process.env.ADMIN_PASSWORD_HASH;
  await ctx.cleanup();
});

const formOf = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("login / logout", () => {
  it("rejects a wrong password and sets no cookie", async () => {
    expect(await actions.login(undefined, formOf({ username: "admin", password: "bad" }))).toEqual({ error: "Wrong username or password", username: "admin" });
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  });
  it("sets the session cookie and redirects on success", async () => {
    await expect(actions.login(undefined, formOf({ username: "admin", password: "pw" }))).rejects.toThrow("NEXT_REDIRECT:/admin");
    expect(jar.get(SESSION_COOKIE)).toBeTruthy();
  });
  it("logout clears the cookie", async () => {
    await signIn();
    await expect(actions.logout()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    expect(deleted).toContain(SESSION_COOKIE);
  });
});

describe("session guard on every action", () => {
  it("throws without a session and changes nothing", async () => {
    const before = await ctx.store.getProductById("p1");
    await expect(actions.toggleStock("p1", "pot-big", false)).rejects.toThrow("Unauthorized");
    await expect(actions.deleteProduct("p1")).rejects.toThrow("Unauthorized");
    await expect(actions.setOrderStatus("x", "confirmed")).rejects.toThrow("Unauthorized");
    await expect(actions.setLeadStatus("x", "handled")).rejects.toThrow("Unauthorized");
    await expect(actions.sendTestAlert()).rejects.toThrow("Unauthorized");
    await expect(actions.retryTelegram()).rejects.toThrow("Unauthorized");
    await expect(actions.saveSettings({} as never)).rejects.toThrow("Unauthorized");
    await expect(actions.saveProduct({} as never)).rejects.toThrow("Unauthorized");
    expect(await ctx.store.getProductById("p1")).toEqual(before);
    expect(reval).not.toHaveBeenCalled();
    expect(tg).not.toHaveBeenCalled();
  });
});

describe("toggleStock", () => {
  it("changes only that option and revalidates both languages", async () => {
    await signIn();
    await actions.toggleStock("p1", "pot-big", false);
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.options.filter((o) => !o.inStock).map((o) => o.key)).toEqual(["pot-big"]);
    expect(p.inStock).toBe(true);
    const paths = reval.mock.calls.map((c) => c[0]);
    expect(paths).toEqual(expect.arrayContaining(["/en/plants/rose", "/ne/plants/rose", "/en", "/ne", "/en/shop", "/ne/shop", "/en/shop/perennials", "/ne/shop/perennials"]));
    // the [lang] root layout embeds the catalog (cart repricing, search index)
    expect(reval).toHaveBeenCalledWith("/[lang]", "layout");
  });
  it("null optionKey flips whole-plant stock", async () => {
    await signIn();
    await actions.toggleStock("p1", null, false);
    expect((await ctx.store.getProductById("p1"))!.inStock).toBe(false);
  });
});

describe("saveProduct", () => {
  const input = async (over: Partial<ProductInput> = {}): Promise<ProductInput> => {
    const p = (await ctx.store.getProductById("p1"))!;
    return {
      id: p.id, slug: p.slug, name: p.name, localName: p.localName, scientificName: p.scientificName,
      category: p.category, subcategory: p.subcategory, shortDescription: p.shortDescription,
      description: p.description, care: p.care, images: p.images,
      options: p.options.map((o) => ({ key: o.key, label: o.label, price: o.price, inStock: o.inStock })),
      inStock: p.inStock, featured: p.featured, plantOfTheMonth: p.plantOfTheMonth, ...over,
    };
  };
  it("keeps the delivery load tag on save, ignores junk, and clears it when unset", async () => {
    await signIn();
    const i = await input();
    i.options = i.options.map((o) => (o.key === "bag-small" ? { ...o, load: "none" as const } : o.key === "pot-small" ? { ...o, load: "bogus" as never } : o));
    expect(await actions.saveProduct(i)).toMatchObject({ ok: true });
    const saved = (await ctx.store.getProductById("p1"))!;
    expect(saved.options.find((o) => o.key === "bag-small")!.load).toBe("none");
    expect(saved.options.find((o) => o.key === "pot-small")!.load).toBeUndefined();
    const i2 = await input();
    expect(await actions.saveProduct({ ...i2, options: i2.options.map((o) => ({ ...o, load: undefined })) })).toMatchObject({ ok: true });
    expect((await ctx.store.getProductById("p1"))!.options.every((o) => o.load === undefined)).toBe(true);
  });
  it("rejects an in-stock option with price 0 (blank price input), saves nothing", async () => {
    await signIn();
    const i = await input();
    i.options = i.options.map((o) => (o.key === "pot-big" ? { ...o, price: 0, inStock: true } : o));
    const r = await actions.saveProduct(i);
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toMatch(/Big pot.*price/i);
    expect((await ctx.store.getProductById("p1"))!.options.find((o) => o.key === "pot-big")!.price).not.toBe(0);
  });
  it("allows price 0 on an option that is switched off", async () => {
    await signIn();
    const i = await input();
    i.options = i.options.map((o) => (o.key === "pot-big" ? { ...o, price: 0, inStock: false } : o));
    expect(await actions.saveProduct(i)).toMatchObject({ ok: true });
  });
  it("saving a changed price clears priceIsReference", async () => {
    await signIn();
    const i = await input();
    i.options = i.options.map((o) => (o.key === "pot-big" ? { ...o, price: 555 } : o));
    expect(await actions.saveProduct(i)).toMatchObject({ ok: true });
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.priceIsReference).toBe(false);
    expect(p.options.find((o) => o.key === "pot-big")!.price).toBe(555);
    expect(p.options.find((o) => o.key === "pot-small")!.label.en).toBe("Small pot");
  });
  it("any form save clears priceIsReference, even with unchanged prices", async () => {
    await signIn();
    expect(await actions.saveProduct(await input({ name: "Rose Renamed" }))).toMatchObject({ ok: true });
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.priceIsReference).toBe(false);
    expect(p.name).toBe("Rose Renamed");
  });
  it("inline stock toggles do not clear priceIsReference", async () => {
    await signIn();
    await actions.toggleStock("p1", "pot-big", false);
    expect((await ctx.store.getProductById("p1"))!.priceIsReference).toBe(true);
  });
  it("a new product never overwrites an existing one after a slug rename", async () => {
    await signIn();
    await actions.saveProduct(await input({ slug: "rose-red" }));
    const r = await actions.saveProduct(await input({ id: undefined, slug: "", name: "Rose", localName: "new" }));
    expect(r).toMatchObject({ ok: true, slug: "rose" });
    const orig = (await ctx.store.getProductById("p1"))!;
    expect(orig.slug).toBe("rose-red");
    expect(orig.localName).toBe("गुलाफ");
    expect((await ctx.store.listProducts()).filter((p) => p.name === "Rose")).toHaveLength(2);
  });
  it("creates a product with an auto, unique slug", async () => {
    await signIn();
    const base = await input({ id: undefined, slug: "", name: "Red Rose!" });
    const a = await actions.saveProduct(base);
    expect(a).toMatchObject({ ok: true, slug: "red-rose" });
    const b = await actions.saveProduct(base);
    expect(b).toMatchObject({ ok: true, slug: "red-rose-2" });
    expect((await ctx.store.getProduct("red-rose"))!.priceIsReference).toBe(false);
  });
  it("rejects invalid input with a message and stores nothing", async () => {
    await signIn();
    expect(await actions.saveProduct(await input({ name: "" }))).toMatchObject({ ok: false });
    const bad = await input();
    bad.options[0].price = -5;
    expect(await actions.saveProduct(bad)).toMatchObject({ ok: false });
    expect((await ctx.store.getProductById("p1"))!.name).toBe("Rose");
  });
  it("a renamed size keeps its key; a new row gets a unique URL-safe key", async () => {
    await signIn();
    const i = await input();
    i.options = [
      { ...i.options[0], label: { en: "Tiny pot", ne: "" } }, // renamed, same key
      i.options[1],
      { label: { en: "Jumbo 12\" Pot!", ne: "ठूलो" }, price: 900, inStock: true },
      { label: { en: "Jumbo 12\" Pot!", ne: "" }, price: 950, inStock: true },
    ];
    expect(await actions.saveProduct(i)).toMatchObject({ ok: true });
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.options.map((o) => o.key)).toEqual(["pot-small", "pot-big", "jumbo-12-pot", "jumbo-12-pot-2"]);
    expect(p.options[0].label).toEqual({ en: "Tiny pot", ne: "Tiny pot" }); // empty NE falls back to EN
    expect(p.options[2].label.ne).toBe("ठूलो");
  });
  it("never reuses a key removed in the same save, and ignores a forged key", async () => {
    await signIn();
    const i = await input();
    // drop bag-small, then add a row named so it would slug to "bag-small"; also forge a key on a new row
    i.options = [
      i.options[0],
      { label: { en: "Bag small", ne: "" }, price: 10, inStock: true },
      { key: "evil-key", label: { en: "Forged", ne: "" }, price: 20, inStock: true },
      { key: "pot-small", label: { en: "Dup of first", ne: "" }, price: 30, inStock: true }, // repeated key
    ];
    expect(await actions.saveProduct(i)).toMatchObject({ ok: true });
    const keys = (await ctx.store.getProductById("p1"))!.options.map((o) => o.key);
    expect(keys[0]).toBe("pot-small");
    expect(keys[1]).toBe("bag-small-2"); // "bag-small" was removed in this save: not reused
    expect(keys[2]).toBe("forged");
    expect(keys[3]).toBe("dup-of-first");
    expect(new Set(keys).size).toBe(4);
  });
  it("accepts 1 to 8 sizes only and needs an English name", async () => {
    await signIn();
    const row = (n: number) => ({ label: { en: `Size ${n}`, ne: "" }, price: 100, inStock: true });
    expect(await actions.saveProduct(await input({ options: [] }))).toMatchObject({ ok: false });
    expect(await actions.saveProduct(await input({ options: Array.from({ length: 9 }, (_, n) => row(n)) }))).toMatchObject({ ok: false });
    expect(await actions.saveProduct(await input({ options: [{ label: { en: "  ", ne: "x" }, price: 5, inStock: true }] }))).toMatchObject({ ok: false });
    expect(await actions.saveProduct(await input({ options: [{ label: { en: "x".repeat(41), ne: "" }, price: 5, inStock: true }] }))).toMatchObject({ ok: false });
    expect(await actions.saveProduct(await input({ options: [row(1)] }))).toMatchObject({ ok: true });
    expect(await actions.saveProduct(await input({ options: Array.from({ length: 8 }, (_, n) => row(n)) }))).toMatchObject({ ok: true });
    expect((await ctx.store.getProductById("p1"))!.options).toHaveLength(8);
  });
  it("revalidates old and new slug paths", async () => {
    await signIn();
    await actions.saveProduct(await input({ slug: "rose-new" }));
    const paths = reval.mock.calls.map((c) => c[0]);
    expect(paths).toEqual(expect.arrayContaining(["/en/plants/rose", "/en/plants/rose-new", "/ne/plants/rose-new"]));
  });
});

describe("setOptionPrice", () => {
  it("changes one size price, leaves priceIsReference and the other sizes alone, and revalidates", async () => {
    await signIn();
    expect(await actions.setOptionPrice("p1", "pot-big", 777)).toEqual({ ok: true, price: 777 });
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.options.find((o) => o.key === "pot-big")!.price).toBe(777);
    expect(p.options.find((o) => o.key === "pot-small")!.price).toBe(100);
    expect(p.priceIsReference).toBe(true);
    expect(reval).toHaveBeenCalledWith("/[lang]", "layout");
  });
  it("refuses junk prices, unknown sizes and missing products without throwing", async () => {
    await signIn();
    for (const bad of [0, -5, 1.5, Number.NaN, 100_001, "12" as unknown as number]) {
      expect(await actions.setOptionPrice("p1", "pot-big", bad)).toMatchObject({ ok: false });
    }
    expect(await actions.setOptionPrice("p1", "gone", 50)).toMatchObject({ ok: false });
    expect(await actions.setOptionPrice("nope", "pot-big", 50)).toMatchObject({ ok: false });
    expect((await ctx.store.getProductById("p1"))!.options.find((o) => o.key === "pot-big")!.price).toBe(100);
  });
  it("needs an admin session", async () => {
    await expect(actions.setOptionPrice("p1", "pot-big", 50)).rejects.toThrow("Unauthorized");
  });
});

describe("deleteProduct", () => {
  it("deletes and revalidates", async () => {
    await signIn();
    await actions.deleteProduct("p2");
    expect(await ctx.store.getProductById("p2")).toBeNull();
    expect(reval.mock.calls.map((c) => c[0])).toContain("/en/plants/tulip");
  });
});

describe("saveSettings", () => {
  const base = async () => {
    const s = await ctx.store.getSettings();
    return {
      whatsapp: "", phone: s.phone, email: "", address: s.address, mapQuery: s.mapQuery,
      hours: s.hours, social: s.social, faq: [], offer: s.offer, testimonials: [], payments: s.payments,
    };
  };
  it("saves the delivery rates and rejects negatives", async () => {
    await signIn();
    const rates = { bike: { base: 60, perKm: 30 }, car: { base: 200, perKm: 70 } };
    expect(await actions.saveSettings({ ...(await base()), delivery: rates })).toEqual({ ok: true });
    expect((await ctx.store.getSettings()).delivery).toEqual(rates);
    expect(await actions.saveSettings({ ...(await base()), delivery: { ...rates, bike: { base: -1, perKm: 30 } } })).toMatchObject({ ok: false });
  });
  it("normalises the WhatsApp number", async () => {
    await signIn();
    expect(await actions.saveSettings({ ...(await base()), whatsapp: "98-0106-9699" })).toEqual({ ok: true });
    expect((await ctx.store.getSettings()).whatsapp).toBe("9779801069699");
    expect(reval).toHaveBeenCalledWith("/[lang]", "layout");
  });
  it("saves payment details and rejects a QR link to another site", async () => {
    await signIn();
    const pay = { show: true, bankName: "Nabil", accountName: "PH", accountNumber: "0123", branch: "", qrUrl: "/uploads/qr-1-960.webp" };
    const b = await base();
    expect(await actions.saveSettings({ ...b, payments: { ...b.payments, bank: pay } })).toEqual({ ok: true });
    expect((await ctx.store.getSettings()).payments.bank).toMatchObject({ show: true, accountNumber: "0123" });
    const r = await actions.saveSettings({ ...b, payments: { ...b.payments, bank: { ...pay, qrUrl: "https://evil.example/q.png" } } });
    expect(r.ok).toBe(false);
    expect((await ctx.store.getSettings()).payments.bank.qrUrl).toBe("/uploads/qr-1-960.webp");
  });
  it("rejects an invalid number and keeps the old settings", async () => {
    await signIn();
    const r = await actions.saveSettings({ ...(await base()), whatsapp: "12345" });
    expect(r).toEqual({ ok: false, error: "Enter a Nepali mobile number (98XXXXXXXX)" });
    expect((await ctx.store.getSettings()).whatsapp).toBe("");
  });
  it("allows empty whatsapp, validates email, assigns ids to faq/testimonials", async () => {
    await signIn();
    expect(await actions.saveSettings({ ...(await base()), email: "nope" })).toMatchObject({ ok: false });
    const r = await actions.saveSettings({
      ...(await base()), email: "a@b.com",
      faq: [{ q: { en: "Q?", ne: "" }, a: { en: "A", ne: "" } }, { q: { en: "", ne: "" }, a: { en: "", ne: "" } }],
      testimonials: [{ name: "Sita", text: { en: "Lovely", ne: "" } }],
    });
    expect(r).toEqual({ ok: true });
    const s = await ctx.store.getSettings();
    expect(s.faq).toHaveLength(1); // blank entry dropped
    expect(s.faq[0].id).toBeTruthy();
    expect(s.testimonials[0].name).toBe("Sita");
  });
});

describe("orders, leads, telegram", () => {
  const draft = (over = {}) => ({
    name: "Hari", phone: "+9779801234567", address: "KTM", area: "Kathmandu" as const, deliveryDate: "2027-01-01",
    payment: "Cash on Delivery" as const,
    items: [{ productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
    subtotal: 100, delivery: "by-distance" as const, status: "new" as const, telegramSent: false, lang: "en" as const, ...over,
  });
  it("setOrderStatus / setLeadStatus update the store", async () => {
    await signIn();
    const o = await ctx.store.createOrder(draft(), new Date());
    await actions.setOrderStatus(o.id, "confirmed");
    expect((await ctx.store.listOrders())[0].status).toBe("confirmed");
    const l = await ctx.store.createLead({ name: "S", phone: "9801", topic: "", question: "hi", transcript: [], status: "new", telegramSent: false, lang: "en" });
    await actions.setLeadStatus(l.id, "handled");
    expect((await ctx.store.listLeads())[0].status).toBe("handled");
  });
  it("sendTestAlert sends the fixed text and reports the result", async () => {
    await signIn();
    expect(await actions.sendTestAlert()).toEqual({ ok: true });
    expect(tg).toHaveBeenCalledWith("✅ Test alert from Plant House Manakamana Nursery admin");
    tg.mockResolvedValue({ ok: false });
    expect(await actions.sendTestAlert()).toMatchObject({ ok: false });
  });
  it("retryTelegram resends unsent orders/leads and marks them", async () => {
    await signIn();
    const o1 = await ctx.store.createOrder(draft(), new Date());
    await ctx.store.createOrder(draft({ telegramSent: true }), new Date());
    const l = await ctx.store.createLead({ name: "S", phone: "9801234567", productId: "p1", topic: "", question: "pets?", transcript: [], status: "new", telegramSent: false, lang: "en" });
    expect(await actions.retryTelegram()).toEqual({ ok: true, sent: 2, failed: 0 });
    expect(tg).toHaveBeenCalledTimes(2);
    expect(tg.mock.calls.some((c) => String(c[0]).includes(o1.id))).toBe(true);
    expect(tg.mock.calls.some((c) => String(c[0]).includes("Product: Rose"))).toBe(true);
    expect((await ctx.store.listOrders()).every((o) => o.telegramSent)).toBe(true);
    expect((await ctx.store.listLeads()).find((x) => x.id === l.id)!.telegramSent).toBe(true);
  });
  it("retryTelegram leaves failures unmarked", async () => {
    await signIn();
    await ctx.store.createOrder(draft(), new Date());
    tg.mockResolvedValue({ ok: false });
    expect(await actions.retryTelegram()).toEqual({ ok: true, sent: 0, failed: 1 });
    expect((await ctx.store.listOrders())[0].telegramSent).toBe(false);
  });
});
