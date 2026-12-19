// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupStore, post, tomorrowNepal } from "./api.helpers";
import { makeProduct } from "./fixtures";
import type { ProductInput } from "@/app/admin/_lib/types";

const auth = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/adminSession", () => ({
  requireAdmin: async () => {
    if (!auth.ok) throw new Error("Unauthorized");
  },
  hasAdminSession: async () => auth.ok,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({}), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => ({ ok: true })) }));

import { revalidatePath } from "next/cache";
import * as actions from "@/app/admin/actions";
import * as panel from "@/app/admin/panelActions";
import { POST } from "@/app/api/orders/route";

let ctx: Awaited<ReturnType<typeof setupStore>>;
beforeEach(async () => {
  ctx = await setupStore();
  auth.ok = true;
  vi.mocked(revalidatePath).mockClear();
});
afterEach(() => ctx.cleanup());

const orderInput = {
  name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu" as const, deliveryDate: "2026-12-20",
  payment: "Cash on Delivery" as const,
  items: [{ productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
  subtotal: 100, delivery: "by-distance" as const, status: "new" as const, telegramSent: false, lang: "en" as const,
};

describe("openOrder", () => {
  it("sets seenAt once, only for an admin", async () => {
    const o = await ctx.store.createOrder(orderInput, new Date());
    auth.ok = false;
    await expect(panel.openOrder(o.id)).rejects.toThrow("Unauthorized");
    expect((await ctx.store.getOrder(o.id))?.seenAt).toBeUndefined();
    auth.ok = true;
    await panel.openOrder(o.id);
    const first = (await ctx.store.getOrder(o.id))?.seenAt;
    expect(first).toBeDefined();
    await panel.openOrder(o.id);
    expect((await ctx.store.getOrder(o.id))?.seenAt).toBe(first);
  });
  it("listing orders never marks them seen", async () => {
    const o = await ctx.store.createOrder(orderInput, new Date());
    await ctx.store.listOrders();
    await ctx.store.getOrder(o.id);
    expect((await ctx.store.getOrder(o.id))?.seenAt).toBeUndefined();
  });
});

describe("bulk prices", () => {
  const req = { category: "perennials", subcategory: null, optionKey: "all", mode: "percent", value: 10 };

  it("preview reads the stored prices, writes nothing", async () => {
    const r = await panel.previewBulkPrices(req);
    expect(r).toMatchObject({ ok: true, products: 2, matched: 2 });
    if (r.ok) expect(r.rows[0]).toMatchObject({ productId: "p1", oldPrice: 100, newPrice: 110 });
    expect((await ctx.store.getProductById("p1"))?.options[0].price).toBe(100);
  });
  it("apply writes the new prices, keeps the reference flag, refreshes the shop", async () => {
    await ctx.store.upsertProduct(makeProduct({ id: "p3", slug: "monstera", category: "indoor" }));
    const r = await panel.previewBulkPrices(req);
    if (!r.ok) throw new Error("preview failed");
    const done = await panel.applyBulkPrices(req, r.fingerprint);
    expect(done).toEqual({ ok: true, products: 2, prices: 8 });
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.options.map((o) => o.price)).toEqual([110, 110, 110, 110]);
    expect(p.priceIsReference).toBe(true);
    expect((await ctx.store.getProductById("p2"))?.options[0].price).toBe(220);
    expect((await ctx.store.getProductById("p3"))?.options[0].price).toBe(100); // other section untouched
    expect(vi.mocked(revalidatePath)).toHaveBeenCalled();
  });
  it("apply writes only prices: a stock change after the preview survives", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 9, name: "Rose" }));
    const r = await panel.previewBulkPrices(req);
    if (!r.ok) throw new Error("preview failed");
    await ctx.store.adjustStock("p1", -4); // an order lands between preview and confirm
    await ctx.store.upsertProduct({ ...(await ctx.store.getProductById("p1"))!, description: "edited meanwhile" });
    expect(await panel.applyBulkPrices(req, r.fingerprint)).toMatchObject({ ok: true });
    const p = (await ctx.store.getProductById("p1"))!;
    expect(p.stockQty).toBe(5);
    expect(p.description).toBe("edited meanwhile");
    expect(p.options[0].price).toBe(110);
  });
  it("refuses to apply when the data moved since the preview", async () => {
    const r = await panel.previewBulkPrices(req);
    if (!r.ok) throw new Error("preview failed");
    await ctx.store.upsertProduct(makeProduct({ options: makeProduct().options.map((o) => ({ ...o, price: 120 })) }));
    const done = await panel.applyBulkPrices(req, r.fingerprint);
    expect(done).toMatchObject({ ok: false, error: expect.stringMatching(/Prices changed since the preview/) });
    expect((await ctx.store.getProductById("p1"))?.options[0].price).toBe(120);
  });
  it("never trusts client prices: extra fields are ignored and bad input is rejected", async () => {
    const ev = { ...req, newPrice: 1, products: [{ id: "p1", price: 1 }] };
    const r = await panel.previewBulkPrices(ev);
    if (r.ok) expect(r.rows[0].newPrice).toBe(110);
    expect(await panel.previewBulkPrices({ ...req, value: 9999 })).toMatchObject({ ok: false });
    expect(await panel.previewBulkPrices({ ...req, category: "x" })).toMatchObject({ ok: false });
    expect(await panel.previewBulkPrices({ ...req, value: Number.NaN })).toMatchObject({ ok: false });
    expect(await panel.applyBulkPrices({ ...req, mode: "set", value: 0 }, "x")).toMatchObject({ ok: false });
  });
  it("reports an empty section and a no-op", async () => {
    expect(await panel.previewBulkPrices({ ...req, category: "fruit" })).toEqual({ ok: false, error: "No products in that section" });
    await ctx.store.upsertProduct(makeProduct({ id: "p3", slug: "monstera", category: "indoor" }));
    expect(await panel.previewBulkPrices({ ...req, category: "indoor", mode: "set", value: 100 })).toMatchObject({ ok: false, error: expect.stringMatching(/Nothing would change/) });
  });
  it("needs an admin", async () => {
    auth.ok = false;
    await expect(panel.previewBulkPrices(req)).rejects.toThrow("Unauthorized");
    await expect(panel.applyBulkPrices(req, "x")).rejects.toThrow("Unauthorized");
    expect((await ctx.store.getProductById("p1"))?.options[0].price).toBe(100);
  });
});

describe("stock through admin actions", () => {
  const body = (qty: number) => ({
    lines: [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty, unitPrice: 100 }],
    customer: { name: "Sita Rai", phone: "9812345678", email: "", address: "Pokhara", area: "Other", deliveryDate: tomorrowNepal(), payment: "Cash on Delivery", notes: "" },
    lang: "en", hp: "", elapsedMs: 10_000,
  });

  it("cancelling an order puts its units back once; setting it to cancelled again adds nothing", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 5 }));
    const { id } = await (await POST(post("/api/orders", body(2)))).json();
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(3);
    await actions.setOrderStatus(id, "cancelled");
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(5);
    await actions.setOrderStatus(id, "confirmed");
    await actions.setOrderStatus(id, "cancelled");
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(5);
  });
  it("other status changes leave stock alone", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 5 }));
    const { id } = await (await POST(post("/api/orders", body(1)))).json();
    await actions.setOrderStatus(id, "confirmed");
    await actions.setOrderStatus(id, "delivered");
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(4);
  });
  it("saveProduct stores a stock count, empty means not counted, junk is refused", async () => {
    const p = (await ctx.store.getProductById("p1"))!;
    const input = (over: Partial<ProductInput>): ProductInput => ({ ...p, options: p.options.map((o) => ({ key: o.key, label: o.label, price: o.price, inStock: o.inStock })), ...over });
    expect(await actions.saveProduct(input({ stockQty: 7 }))).toMatchObject({ ok: true });
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(7);
    expect(await actions.saveProduct(input({ stockQty: null }))).toMatchObject({ ok: true });
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBeNull();
    expect(await actions.saveProduct(input({ stockQty: -1 }))).toMatchObject({ ok: false });
    expect(await actions.saveProduct(input({ stockQty: 1.5 }))).toMatchObject({ ok: false });
  });
});

describe("setOrderPaid", () => {
  const online = { payment: "eSewa" as const, paymentStatus: "pending" as const, esewa: { env: "test" as const, uuids: ["u"], attempts: 1 } };
  it("is admin only", async () => {
    const o = await ctx.store.createOrder(orderInput, new Date());
    auth.ok = false;
    await expect(panel.setOrderPaid(o.id, true)).rejects.toThrow("Unauthorized");
    expect((await ctx.store.getOrder(o.id))?.manualPayment).toBeUndefined();
  });
  it("marks a cash order paid by owner, then undoes it, and refreshes the orders page", async () => {
    const o = await ctx.store.createOrder(orderInput, new Date());
    expect(await panel.setOrderPaid(o.id, true)).toEqual({ ok: true, paid: true });
    expect((await ctx.store.getOrder(o.id))?.manualPayment).toMatchObject({ by: "owner" });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/orders");
    expect(await panel.setOrderPaid(o.id, false)).toEqual({ ok: true, paid: false });
    expect((await ctx.store.getOrder(o.id))?.manualPayment).toBeUndefined();
  });
  it("an awaiting eSewa order may be marked paid by the owner; gateway fields stay as they were", async () => {
    const o = await ctx.store.createOrder({ ...orderInput, ...online }, new Date());
    expect(await panel.setOrderPaid(o.id, true)).toEqual({ ok: true, paid: true });
    expect(await ctx.store.getOrder(o.id)).toMatchObject({ paymentStatus: "pending", esewa: { uuids: ["u"], attempts: 1 }, manualPayment: { by: "owner" } });
  });
  it("refuses to mark or undo a payment the gateway confirmed", async () => {
    const o = await ctx.store.createOrder({ ...orderInput, ...online, paymentStatus: "paid" }, new Date());
    expect(await panel.setOrderPaid(o.id, true)).toMatchObject({ ok: false });
    expect(await panel.setOrderPaid(o.id, false)).toMatchObject({ ok: false });
    expect(await ctx.store.getOrder(o.id)).toMatchObject({ paymentStatus: "paid" });
    expect((await ctx.store.getOrder(o.id))?.manualPayment).toBeUndefined();
  });
  it("refuses a cancelled order and an unknown one", async () => {
    const o = await ctx.store.createOrder({ ...orderInput, status: "cancelled" }, new Date());
    expect(await panel.setOrderPaid(o.id, true)).toMatchObject({ ok: false });
    expect(await panel.setOrderPaid("nope", true)).toEqual({ ok: false, error: "Order not found" });
  });
});
