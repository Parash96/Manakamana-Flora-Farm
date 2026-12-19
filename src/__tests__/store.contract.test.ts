import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalStore } from "@/data/localStore";
import { defaultSettings } from "@/data/store";
import type { DataStore } from "@/data/store";
import { productSchema } from "@/data/schemas";
import type { Order } from "@/data/types";
import { makeProduct } from "./fixtures";

const orderInput: Omit<Order, "id" | "createdAt"> = {
  name: "A",
  phone: "+9779812345678",
  address: "x",
  area: "Kathmandu",
  deliveryDate: "2026-12-20",
  payment: "Cash on Delivery",
  items: [{ productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
  subtotal: 100,
  delivery: "by-distance",
  status: "new",
  telegramSent: false,
  lang: "en",
};

describe("LocalStore contract", () => {
  let dir: string;
  let store: DataStore;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "mff-"));
    store = new LocalStore({ dir });
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("20 concurrent createOrder calls give distinct sequential IDs", async () => {
    const now = new Date("2026-12-13T06:00:00Z");
    const orders = await Promise.all(Array.from({ length: 20 }, () => store.createOrder(orderInput, now)));
    const ids = orders.map((o) => o.id);
    expect(new Set(ids).size).toBe(20);
    const seqs = ids.map((i) => Number(i.split("-")[2])).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect((await store.listOrders()).length).toBe(20);
  });

  it("a failed orders write never reuses an id (sequence is written first)", async () => {
    const { mkdir } = await import("node:fs/promises");
    const blocker = path.join(dir, `orders.json.${process.pid}.tmp`);
    await mkdir(blocker, { recursive: true });
    await expect(store.createOrder(orderInput, new Date("2026-12-14T06:00:00Z"))).rejects.toThrow();
    await rm(blocker, { recursive: true, force: true });
    const o = await store.createOrder(orderInput, new Date("2026-12-14T06:00:00Z"));
    expect(o.id).toBe("MFF-20261214-0002");
  });

  it("restarts the sequence on a new Nepal day", async () => {
    await store.createOrder(orderInput, new Date("2026-12-13T06:00:00Z"));
    const o = await store.createOrder(orderInput, new Date("2026-12-13T18:20:00Z"));
    expect(o.id).toBe("MFF-20261214-0001");
  });

  it("setStock changes only the named option, or the whole plant for null", async () => {
    await store.upsertProduct(makeProduct());
    await store.setStock("p1", "pot-big", false);
    let p = (await store.getProduct("rose"))!;
    expect(p.options.map((o) => [o.key, o.inStock])).toEqual([
      ["pot-small", true], ["pot-big", false], ["bag-small", true], ["bag-big-7in", true],
    ]);
    expect(p.inStock).toBe(true);
    await store.setStock("p1", null, false);
    p = (await store.getProductById("p1"))!;
    expect(p.inStock).toBe(false);
  });

  it("lists, filters and deletes products", async () => {
    await store.upsertProduct(makeProduct());
    await store.upsertProduct(makeProduct({ id: "p2", slug: "mango", name: "Mango", category: "fruit", sortOrder: -1 }));
    expect((await store.listProducts()).map((p) => p.id)).toEqual(["p2", "p1"]);
    expect((await store.listProducts({ category: "fruit" })).length).toBe(1);
    await store.deleteProduct("p2");
    expect(await store.getProduct("mango")).toBeNull();
  });

  it("hit allows 5 then denies the 6th within the window, then recovers", async () => {
    const now = new Date("2026-12-13T06:00:00Z");
    for (let i = 0; i < 5; i++) expect(await store.hit("ip:1", 5, 3600_000, now)).toBe(true);
    expect(await store.hit("ip:1", 5, 3600_000, now)).toBe(false);
    expect(await store.hit("ip:2", 5, 3600_000, now)).toBe(true);
    expect(await store.hit("ip:1", 5, 3600_000, new Date(now.getTime() + 3600_001))).toBe(true);
  });

  it("settings default then round-trip", async () => {
    const d = await store.getSettings();
    expect(d).toEqual(defaultSettings());
    expect(d.faq).toEqual([]);
    expect(d.offer.enabled).toBe(false);
    const s = { ...d, whatsapp: "9779812345678", offer: { enabled: true, text: { en: "Sale", ne: "छुट" } } };
    await store.saveSettings(s);
    expect(await store.getSettings()).toEqual(s);
  });

  it("getOrder and setPayment: uuids accumulate and paid is final", async () => {
    const o = await store.createOrder({ ...orderInput, payment: "eSewa", paymentStatus: "pending", esewa: { env: "test", uuids: ["u1"], attempts: 1 } }, new Date());
    expect((await store.getOrder(o.id))?.paymentStatus).toBe("pending");
    expect(await store.getOrder("MFF-20200101-0001")).toBeNull();
    await store.setPayment(o.id, { esewa: { env: "test", uuids: ["u2"], attempts: 2 } });
    expect((await store.getOrder(o.id))!.esewa).toMatchObject({ uuids: ["u1", "u2"], attempts: 2 });
    await store.setPayment(o.id, { paymentStatus: "paid", esewa: { env: "test", uuids: [], attempts: 0, refId: "R1", paidAt: "2026-12-18T00:00:00.000Z" } });
    await store.setPayment(o.id, { paymentStatus: "failed", esewa: { env: "test", uuids: ["u3"], attempts: 3, refId: "OTHER" } });
    const got = (await store.getOrder(o.id))!;
    expect(got.paymentStatus).toBe("paid");
    expect(got.esewa).toMatchObject({ refId: "R1", paidAt: "2026-12-18T00:00:00.000Z", uuids: ["u1", "u2", "u3"] });
    await store.setPayment("nope", { paymentStatus: "paid" }); // no throw
    const o2 = await store.createOrder({ ...orderInput, payment: "Khalti", paymentStatus: "pending" }, new Date());
    expect(await store.setPayment(o2.id, { paymentStatus: "pending" })).toBe(false);
    expect(await store.setPayment(o2.id, { paymentStatus: "paid" })).toBe(true); // the one call that flips it
    expect(await store.setPayment(o2.id, { paymentStatus: "paid" })).toBe(false);
  });

  it("setPayment with khalti: pidxs accumulate, paid is final, refunded is one-way", async () => {
    const o = await store.createOrder({ ...orderInput, payment: "Khalti", paymentStatus: "pending", khalti: { env: "test", pidxs: ["k1"], attempts: 1 } }, new Date());
    await store.setPayment(o.id, { khalti: { env: "test", pidxs: ["k2"], attempts: 2 } });
    expect((await store.getOrder(o.id))!.khalti).toMatchObject({ pidxs: ["k1", "k2"], attempts: 2 });
    await store.setPayment(o.id, { paymentStatus: "paid", khalti: { env: "test", pidxs: [], attempts: 0, transactionId: "T1", paidAt: "2026-12-19T00:00:00.000Z" } });
    await store.setPayment(o.id, { paymentStatus: "failed", khalti: { env: "test", pidxs: ["k3"], attempts: 3, transactionId: "OTHER" } });
    let got = (await store.getOrder(o.id))!;
    expect(got.paymentStatus).toBe("paid");
    expect(got.khalti).toMatchObject({ transactionId: "T1", paidAt: "2026-12-19T00:00:00.000Z", pidxs: ["k1", "k2", "k3"] });
    expect(got.khalti!.refunded).toBeUndefined();
    await store.setPayment(o.id, { khalti: { env: "test", pidxs: [], attempts: 0, refunded: true } });
    await store.setPayment(o.id, { khalti: { env: "test", pidxs: [], attempts: 0, refunded: false } });
    got = (await store.getOrder(o.id))!;
    expect(got).toMatchObject({ paymentStatus: "paid", khalti: { refunded: true, transactionId: "T1" } });
  });

  it("order status, leads and telegram flags", async () => {
    const o = await store.createOrder(orderInput, new Date());
    await store.setOrderStatus(o.id, "confirmed");
    await store.markTelegram("order", o.id, true);
    const got = (await store.listOrders())[0];
    expect(got.status).toBe("confirmed");
    expect(got.telegramSent).toBe(true);
    const l = await store.createLead(
      { name: "B", phone: "+9779812345678", topic: "t", question: "q", transcript: [], status: "new", telegramSent: false, lang: "ne" },
      new Date(),
    );
    await store.setLeadStatus(l.id, "handled");
    await store.markTelegram("lead", l.id, true);
    const [lead] = await store.listLeads();
    expect(lead).toMatchObject({ status: "handled", telegramSent: true });
  });
});

describe("productSchema", () => {
  it("accepts a valid plant", () => {
    expect(productSchema.safeParse(makeProduct()).success).toBe(true);
  });
  const opt = (key: string, en = key) => ({ key, label: { en, ne: "" }, price: 100, inStock: true });
  const withOptions = (options: ReturnType<typeof opt>[]) => makeProduct({ options });
  it("accepts 1 to 8 custom options on a plant", () => {
    expect(productSchema.safeParse(withOptions([opt("small")])).success).toBe(true);
    const eight = Array.from({ length: 8 }, (_, n) => opt(`size-${n}`));
    expect(productSchema.safeParse(withOptions(eight)).success).toBe(true);
    expect(productSchema.safeParse(makeProduct({ options: makeProduct().options.slice(0, 2) })).success).toBe(true);
  });
  it("rejects 0 or 9 options", () => {
    expect(productSchema.safeParse(withOptions([])).success).toBe(false);
    const nine = Array.from({ length: 9 }, (_, n) => opt(`size-${n}`));
    expect(productSchema.safeParse(withOptions(nine)).success).toBe(false);
  });
  it("rejects duplicate keys, bad key shapes and an empty English name", () => {
    expect(productSchema.safeParse(withOptions([opt("a"), opt("a")])).success).toBe(false);
    for (const key of ["", "Big Pot", "pot_big", "a/b", "ünï"]) {
      expect(productSchema.safeParse(withOptions([opt(key, "Name")])).success, key).toBe(false);
    }
    expect(productSchema.safeParse(withOptions([opt("ok", "")])).success).toBe(false);
    expect(productSchema.safeParse(withOptions([opt("ok", "   ")])).success).toBe(false);
    expect(productSchema.safeParse(withOptions([opt("ok", "x".repeat(41))])).success).toBe(false);
  });
  it("allows free-form keys for supplies", () => {
    const p = makeProduct({
      category: "supplies",
      options: [{ key: "5kg", label: { en: "5 kg", ne: "५ केजी" }, price: 300, inStock: true }],
    });
    expect(productSchema.safeParse(p).success).toBe(true);
  });
});
