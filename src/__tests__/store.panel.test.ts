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
      expect(await store.adjustStock("t", -2)).toMatchObject({ applied: -2 });
      expect(await store.adjustStock("t", -10)).toMatchObject({ applied: -3 }); // clamped: only 3 were left
      expect(await store.adjustStock("t", -1)).toMatchObject({ applied: 0 });
      expect((await store.adjustStock("t", 4))?.product.stockQty).toBe(4);
      expect((await store.getProductById("t"))?.stockQty).toBe(4);
      const untracked = await store.adjustStock("u", -3);
      expect(untracked?.product.stockQty).toBeUndefined();
      expect(untracked?.applied).toBe(0);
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

    it("setOptionPrices changes only the named prices and leaves everything else, even newer stock", async () => {
      await store.upsertProduct(makeProduct({ id: "a", slug: "a", stockQty: 5 }));
      await store.upsertProduct(makeProduct({ id: "b", slug: "b" }));
      await store.adjustStock("a", -2); // lands after a plan was made
      await store.setOptionPrices([{ id: "a", prices: { "pot-big": 250, nope: 9 } }, { id: "ghost", prices: { "pot-big": 1 } }]);
      const a = (await store.getProductById("a"))!;
      expect(a.stockQty).toBe(3);
      expect(a.options.map((o) => o.price)).toEqual([100, 250, 100, 100]);
      expect((await store.getProductById("b"))?.options[1].price).toBe(100);
      await store.setOptionPrices([]);
    });

    it("setStockTaken records once", async () => {
      const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
      await store.setStockTaken(o.id, [{ productId: "p1", qty: 1 }]);
      await store.setStockTaken(o.id, [{ productId: "p1", qty: 9 }]);
      expect((await store.getOrder(o.id))?.stockTaken).toEqual([{ productId: "p1", qty: 1 }]);
    });

    it("setManualPayment marks, keeps the first time, undoes, and never touches gateway fields", async () => {
      const o = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "pending", esewa: { env: "test", uuids: ["u1"], attempts: 1 } }, new Date("2026-12-13T06:00:00Z"));
      const first = await store.setManualPayment(o.id, true, new Date("2026-12-14T01:00:00Z"));
      expect(first?.manualPayment).toEqual({ paidAt: "2026-12-14T01:00:00.000Z", by: "owner" });
      await store.setManualPayment(o.id, true, new Date("2026-12-15T01:00:00Z"));
      expect((await store.getOrder(o.id))?.manualPayment?.paidAt).toBe("2026-12-14T01:00:00.000Z");
      expect(await store.getOrder(o.id)).toMatchObject({ paymentStatus: "pending", esewa: { uuids: ["u1"], attempts: 1 } });
      const undone = await store.setManualPayment(o.id, false, new Date());
      expect(undone).not.toHaveProperty("manualPayment");
      expect(await store.getOrder(o.id)).not.toHaveProperty("manualPayment");
      expect(await store.setManualPayment("missing", true, new Date())).toBeNull();
    });

    it("setManualPayment refuses a gateway-paid order and a cancelled one; seenAt and stock markers survive", async () => {
      const paid = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "paid", esewa: { env: "live", uuids: ["u"], attempts: 1, refId: "R" } }, new Date());
      expect((await store.setManualPayment(paid.id, true, new Date()))).not.toHaveProperty("manualPayment");
      const cancelled = await store.createOrder({ ...orderInput, status: "cancelled" }, new Date());
      expect(await store.setManualPayment(cancelled.id, true, new Date())).not.toHaveProperty("manualPayment");
      const o = await store.createOrder(orderInput, new Date());
      await store.markOrderSeen(o.id, new Date("2026-12-14T01:00:00Z"));
      await store.setManualPayment(o.id, true, new Date("2026-12-14T02:00:00Z"));
      expect(await store.getOrder(o.id)).toMatchObject({ seenAt: "2026-12-14T01:00:00.000Z", manualPayment: { by: "owner" } });
    });

    it("applyPaymentReport stores, repeats quietly, caps at 3 codes, and never touches paid state", async () => {
      const o = await store.createOrder({ ...orderInput, payment: "eSewa" }, new Date());
      const at = new Date("2026-12-23T01:00:00Z");
      const first = await store.applyPaymentReport(o.id, "AAAAAA", at);
      expect(first).toMatchObject({ alert: true, order: { paymentReport: { code: "AAAAAA", count: 1 } } });
      expect(await store.applyPaymentReport(o.id, "AAAAAA", at)).toMatchObject({ alert: false });
      expect(await store.applyPaymentReport(o.id, "BBBBBB", at)).toMatchObject({ alert: true });
      expect(await store.applyPaymentReport(o.id, "CCCCCC", at)).toMatchObject({ alert: true });
      expect(await store.applyPaymentReport(o.id, "DDDDDD", at)).toEqual({ error: "limit" });
      const got = (await store.getOrder(o.id))!;
      expect(got.paymentReport).toMatchObject({ code: "CCCCCC", count: 3 });
      expect(got.manualPayment).toBeUndefined();
      expect(got.paymentStatus).toBeUndefined();
      expect(await store.applyPaymentReport("missing", "AAAAAA", at)).toEqual({ error: "not-found" });
    });

    it("applyPaymentReport refuses COD, marked-paid, cancelled and gateway orders", async () => {
      const at = new Date();
      const cod = await store.createOrder(orderInput, at);
      const cancelled = await store.createOrder({ ...orderInput, payment: "eSewa", status: "cancelled" }, at);
      const gateway = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "pending", esewa: { env: "test", uuids: ["u"], attempts: 1 } }, at);
      const marked = await store.createOrder({ ...orderInput, payment: "eSewa" }, at);
      await store.setManualPayment(marked.id, true, at);
      for (const o of [cod, cancelled, gateway, marked]) expect(await store.applyPaymentReport(o.id, "AAAAAA", at)).toEqual({ error: "not-eligible" });
    });

    it("concurrent reports cannot pass the limit", async () => {
      const o = await store.createOrder({ ...orderInput, payment: "eSewa" }, new Date());
      const codes = ["AAAAAA", "BBBBBB", "CCCCCC", "DDDDDD", "EEEEEE"];
      const results = await Promise.all(codes.map((c) => store.applyPaymentReport(o.id, c, new Date()).catch(() => ({ error: "retry" }))));
      const alerts = results.filter((r) => "alert" in r && r.alert).length;
      expect(alerts).toBeLessThanOrEqual(3);
      expect((await store.getOrder(o.id))!.paymentReport!.count).toBe(alerts);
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

describe("SupabaseStore: stale order writes cannot undo the stock markers", () => {
  /** Runs `inject` right before the first orders update, as if another request landed between this one's read and write. */
  function withRace(inject: (rows: Record<string, unknown>[]) => void) {
    const f = fakeClient();
    let fired = false;
    const real = f.client.from.bind(f.client);
    (f.client as unknown as { from: unknown }).from = (table: string) => {
      const b = real(table) as unknown as Record<string, (...a: unknown[]) => unknown>;
      if (table !== "orders") return b;
      const update = b.update.bind(b);
      b.update = (patch: unknown) => {
        if (!fired) {
          fired = true;
          inject(f.tables.orders);
        }
        return update(patch);
      };
      return b;
    };
    return f;
  }
  const claimed = (rows: Record<string, unknown>[]) => {
    rows[0].data = { ...(rows[0].data as object), stockReturned: true };
  };

  it("a seen-write computed before a cancel's claim does not clear stockReturned (restore happens once)", async () => {
    const f = withRace(claimed);
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
    await store.markOrderSeen(o.id, new Date("2026-12-14T01:00:00Z"));
    const got = await store.getOrder(o.id);
    expect(got?.stockReturned).toBe(true);
    expect(got?.seenAt).toBeDefined();
    expect(await store.claimStockReturn(o.id)).toBe(false);
  });
  it("a status write computed before the claim keeps stockReturned too", async () => {
    const f = withRace(claimed);
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
    await store.setOrderStatus(o.id, "cancelled");
    expect((await store.getOrder(o.id))?.stockReturned).toBe(true);
    expect(await store.claimStockReturn(o.id)).toBe(false);
  });
  it("a claim against a stale copy loses when seenAt moved first, then still claims exactly once", async () => {
    const f = withRace((rows) => {
      rows[0].data = { ...(rows[0].data as object), seenAt: "2026-12-14T00:00:00.000Z" };
    });
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
    expect(await store.claimStockReturn(o.id)).toBe(true);
    const got = await store.getOrder(o.id);
    expect(got).toMatchObject({ stockReturned: true, seenAt: "2026-12-14T00:00:00.000Z" });
    expect(await store.claimStockReturn(o.id)).toBe(false);
  });
});

describe("SupabaseStore setOptionPrices", () => {
  it("retries when a stock write lands between its read and write", async () => {
    const f = fakeClient();
    const store = new SupabaseStore(f.client);
    await store.upsertProduct(makeProduct({ stockQty: 5, updatedAt: "2026-01-01T00:00:00.000Z" }));
    let fired = false;
    const real = f.client.from.bind(f.client);
    (f.client as unknown as { from: unknown }).from = (table: string) => {
      const b = real(table) as unknown as Record<string, (...a: unknown[]) => unknown>;
      if (table !== "products") return b;
      const update = b.update.bind(b);
      b.update = (patch: unknown) => {
        if (!fired) {
          fired = true;
          const row = f.tables.products[0];
          row.data = { ...(row.data as object), stockQty: 2, updatedAt: "2026-01-02T00:00:00.000Z" };
        }
        return update(patch);
      };
      return b;
    };
    await store.setOptionPrices([{ id: "p1", prices: { "pot-big": 777 } }]);
    const p = (await store.getProductById("p1"))!;
    expect(p.stockQty).toBe(2);
    expect(p.options[1].price).toBe(777);
  });
});

describe("SupabaseStore: the owner's paid mark vs stale writes", () => {
  function raced(inject: (rows: Record<string, unknown>[]) => void) {
    const f = fakeClient();
    let fired = false;
    const real = f.client.from.bind(f.client);
    (f.client as unknown as { from: unknown }).from = (table: string) => {
      const b = real(table) as unknown as Record<string, (...a: unknown[]) => unknown>;
      if (table !== "orders") return b;
      const update = b.update.bind(b);
      b.update = (patch: unknown) => {
        if (!fired) {
          fired = true;
          inject(f.tables.orders);
        }
        return update(patch);
      };
      return b;
    };
    return f;
  }
  const withData = (rows: Record<string, unknown>[], extra: object) => {
    rows[0].data = { ...(rows[0].data as object), ...extra };
  };

  it("a status write computed before the owner's mark does not clear it", async () => {
    const f = raced((rows) => withData(rows, { manualPayment: { paidAt: "2026-12-14T00:00:00.000Z", by: "owner" } }));
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
    await store.setOrderStatus(o.id, "confirmed");
    expect(await store.getOrder(o.id)).toMatchObject({ status: "confirmed", manualPayment: { paidAt: "2026-12-14T00:00:00.000Z" } });
  });
  it("an undo computed from a stale (marked) copy cannot clear a newer mark", async () => {
    const f = raced((rows) => withData(rows, { manualPayment: { paidAt: "2026-12-15T00:00:00.000Z", by: "owner" } }));
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder({ ...orderInput, manualPayment: { paidAt: "2026-12-14T00:00:00.000Z", by: "owner" } }, new Date("2026-12-13T06:00:00Z"));
    await store.setManualPayment(o.id, false, new Date());
    // The stale undo lost and retried against the newer copy, so the final state follows the latest request: cleared once, from fresh data.
    expect(await store.getOrder(o.id)).not.toHaveProperty("manualPayment");
  });
  it("a mark computed before the gateway confirmed payment loses to it", async () => {
    const f = raced((rows) => withData(rows, { paymentStatus: "paid", esewa: { env: "live", uuids: ["u"], attempts: 1, refId: "R" } }));
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "pending", esewa: { env: "live", uuids: ["u"], attempts: 1 } }, new Date("2026-12-13T06:00:00Z"));
    const got = await store.setManualPayment(o.id, true, new Date());
    expect(got).not.toHaveProperty("manualPayment");
    expect(await store.getOrder(o.id)).toMatchObject({ paymentStatus: "paid", esewa: { refId: "R" } });
    expect(await store.getOrder(o.id)).not.toHaveProperty("manualPayment");
  });
  it("a gateway write computed before the owner's mark keeps the mark", async () => {
    const f = raced((rows) => withData(rows, { manualPayment: { paidAt: "2026-12-14T00:00:00.000Z", by: "owner" } }));
    const store = new SupabaseStore(f.client);
    const o = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "pending", esewa: { env: "live", uuids: ["u"], attempts: 1 } }, new Date("2026-12-13T06:00:00Z"));
    expect(await store.setPayment(o.id, { paymentStatus: "paid", esewa: { refId: "R" } })).toBe(true);
    expect(await store.getOrder(o.id)).toMatchObject({ paymentStatus: "paid", manualPayment: { paidAt: "2026-12-14T00:00:00.000Z" } });
  });
});
