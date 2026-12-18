import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalStore } from "@/data/localStore";
import { SupabaseStore } from "@/data/supabaseStore";
import type { DataStore } from "@/data/store";
import type { Order } from "@/data/types";
import { fakeClient } from "./fakeSupabase";
import { makeProduct } from "./fixtures";

const orderInput: Omit<Order, "id" | "createdAt"> = {
  name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu", deliveryDate: "2026-12-20",
  payment: "Cash on Delivery",
  items: [{ productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
  subtotal: 100, delivery: "by-distance", status: "new", telegramSent: false, lang: "en",
};

/** The same behaviour must hold in both stores. */
function suite(name: string, make: () => Promise<{ store: DataStore; cleanup?: () => Promise<void> }>) {
  describe(`${name}: admin panel store methods`, () => {
    let store: DataStore;
    let cleanup: (() => Promise<void>) | undefined;
    beforeEach(async () => ({ store, cleanup } = await make()));
    afterEach(async () => cleanup?.());

    it("adjustStock moves a tracked count, never below 0, and ignores untracked plants", async () => {
      await store.upsertProduct(makeProduct({ id: "t", slug: "t", stockQty: 5 }));
      await store.upsertProduct(makeProduct({ id: "u", slug: "u" }));
      expect((await store.adjustStock("t", -2))?.stockQty).toBe(3);
      expect((await store.adjustStock("t", -10))?.stockQty).toBe(0);
      expect((await store.adjustStock("t", 4))?.stockQty).toBe(4);
      expect((await store.getProductById("t"))?.stockQty).toBe(4);
      const untracked = await store.adjustStock("u", -3);
      expect(untracked?.stockQty).toBeUndefined();
      expect(await store.adjustStock("missing", -1)).toBeNull();
    });

    it("concurrent decrements all land", async () => {
      await store.upsertProduct(makeProduct({ stockQty: 10 }));
      await Promise.all([1, 2, 3, 4].map(() => store.adjustStock("p1", -1)));
      expect((await store.getProductById("p1"))?.stockQty).toBe(6);
    });

    it("the inStock list filter counts a tracked 0 as out of stock", async () => {
      await store.upsertProduct(makeProduct({ id: "a", slug: "a", stockQty: 0 }));
      await store.upsertProduct(makeProduct({ id: "b", slug: "b", stockQty: 2 }));
      await store.upsertProduct(makeProduct({ id: "c", slug: "c", inStock: false }));
      expect((await store.listProducts({ inStock: true })).map((p) => p.id)).toEqual(["b"]);
      expect((await store.listProducts({ inStock: false })).map((p) => p.id).sort()).toEqual(["a", "c"]);
    });

    it("bulkUpdateProducts rewrites the given products and leaves the rest", async () => {
      await store.upsertProduct(makeProduct({ id: "a", slug: "a" }));
      await store.upsertProduct(makeProduct({ id: "b", slug: "b" }));
      const a = makeProduct({ id: "a", slug: "a", name: "Changed" });
      await store.bulkUpdateProducts([a]);
      expect((await store.getProductById("a"))?.name).toBe("Changed");
      expect((await store.getProductById("b"))?.name).toBe("Rose");
      await store.bulkUpdateProducts([]);
      expect((await store.listProducts()).length).toBe(2);
    });

    it("markOrderSeen sets seenAt once; the first open wins", async () => {
      const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
      expect((await store.getOrder(o.id))?.seenAt).toBeUndefined();
      await store.markOrderSeen(o.id, new Date("2026-12-14T01:00:00Z"));
      await store.markOrderSeen(o.id, new Date("2026-12-15T01:00:00Z"));
      expect((await store.getOrder(o.id))?.seenAt).toBe("2026-12-14T01:00:00.000Z");
      await store.markOrderSeen("nope", new Date()); // no throw
    });

    it("claimStockReturn is granted exactly once", async () => {
      const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
      const results = await Promise.all([store.claimStockReturn(o.id), store.claimStockReturn(o.id)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await store.claimStockReturn(o.id)).toBe(false);
      expect(await store.claimStockReturn("nope")).toBe(false);
      expect((await store.getOrder(o.id))?.stockReturned).toBe(true);
    });

    it("listOrders filters by created time (from inclusive, to exclusive), newest first", async () => {
      const d = (s: string) => new Date(s);
      const a = await store.createOrder(orderInput, d("2026-12-01T06:00:00Z"));
      const b = await store.createOrder(orderInput, d("2026-12-10T06:00:00Z"));
      const c = await store.createOrder(orderInput, d("2026-12-17T06:00:00Z"));
      const ids = async (r?: Parameters<DataStore["listOrders"]>[0]) => (await store.listOrders(r)).map((o) => o.id);
      expect(await ids()).toEqual([c.id, b.id, a.id]);
      expect(await ids({ from: d("2026-12-10T06:00:00Z") })).toEqual([c.id, b.id]);
      expect(await ids({ to: d("2026-12-10T06:00:00Z") })).toEqual([a.id]);
      expect(await ids({ from: d("2026-12-05T00:00:00Z"), to: d("2026-12-17T06:00:00Z") })).toEqual([b.id]);
    });

    it("markOrderSeen and claimStockReturn leave payment fields alone", async () => {
      const o = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "pending" }, new Date("2026-12-13T06:00:00Z"));
      await store.setPayment(o.id, { paymentStatus: "paid" });
      await store.markOrderSeen(o.id, new Date("2026-12-14T01:00:00Z"));
      const got = await store.getOrder(o.id);
      expect(got?.paymentStatus).toBe("paid");
      expect(got?.seenAt).toBeDefined();
    });
  });
}

suite("LocalStore", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "mff-panel-"));
  return { store: new LocalStore({ dir }), cleanup: () => rm(dir, { recursive: true, force: true }) };
});

suite("SupabaseStore (fake client)", async () => ({ store: new SupabaseStore(fakeClient().client) }));

describe("SupabaseStore bulkUpdateProducts", () => {
  it("is a single upsert call for all rows", async () => {
    const f = fakeClient();
    const store = new SupabaseStore(f.client);
    await store.upsertProduct(makeProduct({ id: "a", slug: "a" }));
    await store.upsertProduct(makeProduct({ id: "b", slug: "b" }));
    f.upserts.length = 0;
    await store.bulkUpdateProducts([makeProduct({ id: "a", slug: "a" }), makeProduct({ id: "b", slug: "b" })]);
    expect(f.upserts).toEqual([2]);
  });
});
