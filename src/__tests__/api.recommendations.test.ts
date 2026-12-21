// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/account/recommendations/route";
import { createCustomerSession, CUSTOMER_COOKIE } from "@/lib/customerSession";
import { getStore } from "@/data/store";
import { PLANT_OPTIONS, type Order } from "@/data/types";
import { setupStore } from "./api.helpers";
import { makeProduct } from "./fixtures";

let ctx: Awaited<ReturnType<typeof setupStore>>;
beforeEach(async () => {
  ctx = await setupStore();
  process.env.SESSION_SECRET = "s".repeat(40);
});
afterEach(async () => {
  delete process.env.SESSION_SECRET;
  await ctx.cleanup();
});

const get = (cookie?: string) => GET(new Request("http://x/api/account/recommendations", { headers: cookie ? { cookie } : {} }));
async function login(id = "C-1") {
  await getStore().createCustomer({ id, email: `${id}@example.com`, name: "Sita", phone: "", verified: true, sv: 0, createdAt: new Date().toISOString() });
  return `${CUSTOMER_COOKIE}=${await createCustomerSession(id, 0)}`;
}
const order = (customerId: string, productId: string): Omit<Order, "id" | "createdAt"> =>
  ({
    name: "N", phone: "9800000000", customerId, address: "A", area: "Pokhara", deliveryDate: "2026-12-30", payment: "Cash on Delivery",
    items: [{ productId, name: productId, optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 777, qty: 3, lineTotal: 2331 }],
    subtotal: 2331, delivery: "by-distance", status: "delivered", telegramSent: false, lang: "en",
  }) as Omit<Order, "id" | "createdAt">;
const noStore = (res: Response) => {
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(res.headers.get("Vary")).toBe("Cookie");
};

describe("GET /api/account/recommendations", () => {
  it("204 with no-store and Vary for a logged-out visitor", async () => {
    const res = await get();
    expect(res.status).toBe(204);
    noStore(res);
  });
  it("204 for a bad session cookie", async () => {
    expect((await get(`${CUSTOMER_COOKIE}=garbage`)).status).toBe(204);
  });
  it("204 for a customer with no orders", async () => {
    const res = await get(await login());
    expect(res.status).toBe(204);
    noStore(res);
  });
  it("200 with card fields only and no order data", async () => {
    await ctx.store.upsertProduct(makeProduct({ id: "p3", slug: "fern", name: "Fern", featured: true }));
    const placed = await ctx.store.createOrder(order("C-1", "p1"), new Date());
    const cookie = await login();
    const res = await get(cookie);
    expect(res.status).toBe(200);
    noStore(res);
    const text = await res.text();
    const body = JSON.parse(text);
    expect(body.buyAgain.map((p: { id: string }) => p.id)).toEqual(["p1"]);
    expect(body.pickedForYou.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining(["p2", "p3"]));
    for (const p of [...body.buyAgain, ...body.pickedForYou]) {
      expect(p).not.toHaveProperty("description");
      expect(p).not.toHaveProperty("care");
    }
    for (const leak of [placed.id, "777", "2331", placed.createdAt.slice(0, 10), "C-1", "qty", "customerId"]) expect(text).not.toContain(leak);
  });
  it("200 with both lists empty when there is history but nothing qualifies", async () => {
    await ctx.store.upsertProduct(makeProduct({ id: "p1", inStock: false }));
    await ctx.store.upsertProduct(makeProduct({ id: "p2", slug: "tulip", inStock: false, options: PLANT_OPTIONS.map((o) => ({ key: o.key, label: o.label, price: 1, inStock: true })) }));
    await ctx.store.createOrder(order("C-1", "p1"), new Date());
    const res = await get(await login());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pickedForYou: [], buyAgain: [] });
  });
  it("only ever sees the caller's own orders", async () => {
    await ctx.store.createOrder(order("C-other", "p1"), new Date());
    expect((await get(await login())).status).toBe(204);
  });
});
