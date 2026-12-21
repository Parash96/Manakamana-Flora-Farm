import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orders/route";
import { reprice } from "@/cart/reprice";
import { matchesFilter } from "@/data/helpers";
import { hasStockLeft, isAvailable, plantInStock, unitsAvailable } from "@/data/stock";
import { restoreOrderStock } from "@/lib/stock";
import { toCardProduct } from "@/shop/cardProduct";
import { toCatalogEntry } from "@/shop/catalog";
import { filterSort } from "@/shop/query";
import { sendTelegram } from "@/lib/telegram";
import { enableManualEsewa, post, setupStore, tomorrowNepal } from "./api.helpers";
import { makeProduct } from "./fixtures";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => ({ ok: true })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
void sendTelegram;

const line = (productId: string, optionKey: string, qty: number, unitPrice = 100) => ({ productId, slug: "x", optionKey, qty, unitPrice });

describe("stock rule", () => {
  const opt = { inStock: true };
  it("isAvailable needs the plant on, the size on, and a count above 0 when tracked", () => {
    expect(isAvailable({ inStock: true, options: [], stockQty: null }, opt)).toBe(true);
    expect(isAvailable({ inStock: true, options: [] }, opt)).toBe(true);
    expect(isAvailable({ inStock: true, options: [], stockQty: 3 }, opt)).toBe(true);
    expect(isAvailable({ inStock: true, options: [], stockQty: 0 }, opt)).toBe(false);
    expect(isAvailable({ inStock: false, options: [], stockQty: 9 }, opt)).toBe(false);
    expect(isAvailable({ inStock: true, options: [], stockQty: 9 }, { inStock: false })).toBe(false);
  });
  it("plantInStock, hasStockLeft and unitsAvailable agree", () => {
    expect(plantInStock(makeProduct({ stockQty: 0 }))).toBe(false);
    expect(plantInStock(makeProduct({ stockQty: 1 }))).toBe(true);
    expect(plantInStock(makeProduct({ inStock: false }))).toBe(false);
    expect(hasStockLeft({ stockQty: undefined })).toBe(true);
    expect(unitsAvailable({ stockQty: 4 })).toBe(4);
    expect(unitsAvailable({ stockQty: null })).toBe(Infinity);
  });
  it("matchesFilter, the shop query, cards and the catalogue treat a tracked 0 as out of stock", () => {
    const sold = makeProduct({ stockQty: 0 });
    expect(matchesFilter(sold, { inStock: true })).toBe(false);
    expect(matchesFilter(sold, { inStock: false })).toBe(true);
    expect(filterSort([sold], { inStockOnly: true })).toEqual([]);
    expect(toCardProduct(sold).inStock).toBe(false);
    expect(toCatalogEntry(sold).inStock).toBe(false);
    expect(toCatalogEntry(makeProduct({ stockQty: 4 }))).toMatchObject({ inStock: true, stockQty: 4 });
    expect("stockQty" in toCatalogEntry(makeProduct())).toBe(false);
  });
});

describe("reprice with tracked stock", () => {
  it("removes lines of a plant counted down to 0", () => {
    const r = reprice([{ ...line("p1", "pot-big", 1) }], [makeProduct({ stockQty: 0 })]);
    expect(r.lines).toEqual([]);
    expect(r.notices).toEqual([{ productId: "p1", optionKey: "pot-big", kind: "out-of-stock" }]);
  });
  it("caps a line above the count and says so (not silent)", () => {
    const r = reprice([line("p1", "pot-big", 5)], [makeProduct({ stockQty: 3 })]);
    expect(r.lines[0].qty).toBe(3);
    expect(r.notices).toEqual([{ productId: "p1", optionKey: "pot-big", kind: "low-stock", available: 3 }]);
    expect(r.subtotal).toBe(300);
  });
  it("shares the count between the sizes of one plant", () => {
    const r = reprice([line("p1", "pot-big", 2), line("p1", "bag-small", 2)], [makeProduct({ stockQty: 3 })]);
    expect(r.lines.map((l) => [l.optionKey, l.qty])).toEqual([["pot-big", 2], ["bag-small", 1]]);
    const r2 = reprice([line("p1", "pot-big", 3), line("p1", "bag-small", 1)], [makeProduct({ stockQty: 3 })]);
    expect(r2.lines.map((l) => l.optionKey)).toEqual(["pot-big"]);
    expect(r2.notices.find((n) => n.optionKey === "bag-small")?.kind).toBe("out-of-stock");
  });
  it("leaves untracked plants and enough stock alone", () => {
    expect(reprice([line("p1", "pot-big", 50)], [makeProduct()]).notices).toEqual([]);
    expect(reprice([line("p1", "pot-big", 3)], [makeProduct({ stockQty: 3 })]).notices).toEqual([]);
  });
});

describe("orders and stock", () => {
  let ctx: Awaited<ReturnType<typeof setupStore>>;
  beforeEach(async () => {
    ctx = await setupStore();
  });
  afterEach(() => ctx.cleanup());
  const order = (lines: unknown[], payment = "Cash on Delivery") => ({
    lines,
    customer: { name: "Sita Rai", phone: "9812345678", email: "", address: "Pokhara", area: "Other", deliveryDate: tomorrowNepal(), payment, notes: "" },
    lang: "en", hp: "", elapsedMs: 10_000,
  });

  it("an order takes its units out of tracked stock; untracked plants are untouched", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 5 }));
    const res = await POST(post("/api/orders", order([line("p1", "pot-big", 2), line("p2", "pot-small", 1, 200)])));
    expect(res.status).toBe(201);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(3);
    expect((await ctx.store.getProductById("p2"))?.stockQty).toBeUndefined();
  });
  it("rejects more than the count with a low-stock notice and saves nothing", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 2 }));
    const res = await POST(post("/api/orders", order([line("p1", "pot-big", 3)])));
    expect(res.status).toBe(409);
    const j = await res.json();
    expect(j.notices[0]).toMatchObject({ kind: "low-stock", available: 2 });
    expect(await ctx.store.listOrders()).toHaveLength(0);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(2);
  });
  it("rejects a plant sitting at 0", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 0 }));
    const res = await POST(post("/api/orders", order([line("p1", "pot-big", 1)])));
    expect(res.status).toBe(409);
    expect((await res.json()).notices[0].kind).toBe("out-of-stock");
  });
  it("decrements for online payment methods too", async () => {
    await enableManualEsewa(ctx.store);
    await ctx.store.upsertProduct(makeProduct({ stockQty: 4 }));
    await POST(post("/api/orders", order([line("p1", "pot-big", 1)], "eSewa")));
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(3);
  });
  it("cancel restores only what was taken: nothing for a plant that was untracked at order time", async () => {
    const { id } = await (await POST(post("/api/orders", order([line("p1", "pot-big", 2)])))).json();
    expect((await ctx.store.getOrder(id))?.stockTaken).toBeUndefined();
    await ctx.store.upsertProduct(makeProduct({ stockQty: 4 })); // owner starts counting afterwards
    expect(await restoreOrderStock(ctx.store, id)).toEqual([]);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(4);
  });
  it("cancel restores only what was taken when the count was clamped at the floor", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 2 }));
    // an order for 5 slips in after the stock check (race): only the 2 that are left can be taken
    const item = { productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 5, lineTotal: 500 };
    const o = await ctx.store.createOrder(
      { name: "A", phone: "+9779812345678", address: "x", area: "Other", deliveryDate: "2027-01-01", payment: "Cash on Delivery", items: [item], subtotal: 500, delivery: "by-distance", status: "new", telegramSent: false, lang: "en" },
      new Date(),
    );
    const { reserveStock } = await import("@/lib/stock");
    await reserveStock(ctx.store, o.id, o.items);
    expect((await ctx.store.getOrder(o.id))?.stockTaken).toEqual([{ productId: "p1", qty: 2 }]);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(0);
    await restoreOrderStock(ctx.store, o.id);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(2); // 2 taken, 2 back, not 5
  });
  it("records what an order took", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 5 }));
    const { id } = await (await POST(post("/api/orders", order([line("p1", "pot-big", 2), line("p2", "pot-small", 1, 200)])))).json();
    expect((await ctx.store.getOrder(id))?.stockTaken).toEqual([{ productId: "p1", qty: 2 }]);
  });
  it("restores stock once when cancelled, never twice", async () => {
    await ctx.store.upsertProduct(makeProduct({ stockQty: 5 }));
    const { id } = await (await POST(post("/api/orders", order([line("p1", "pot-big", 2)])))).json();
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(3);
    expect(await restoreOrderStock(ctx.store, id)).toHaveLength(1);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(5);
    expect(await restoreOrderStock(ctx.store, id)).toEqual([]);
    expect((await ctx.store.getProductById("p1"))?.stockQty).toBe(5);
  });
});
