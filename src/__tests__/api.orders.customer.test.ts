// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orders/route";
import { sendTelegram } from "@/lib/telegram";
import { createCustomerSession, CUSTOMER_COOKIE } from "@/lib/customerSession";
import { toOrderView } from "@/lib/orderView";
import { getStore } from "@/data/store";
import { post, setupStore, tomorrowNepal, TEST_PIN } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("@/lib/roadDistance", async (orig) => ({ ...(await orig<typeof import("@/lib/roadDistance")>()), roadDistanceKm: async () => ({ km: 5, routed: true }) }));

const body = (over: Record<string, unknown> = {}) => ({
  lines: [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 1, unitPrice: 100 }],
  customer: { name: "Sita Rai", phone: "9812345678", email: "sita@example.com", address: "Chauthe", area: "Pokhara", deliveryDate: tomorrowNepal(), payment: "Cash on Delivery", notes: "" },
  lang: "en",
  pin: TEST_PIN,
  hp: "",
  elapsedMs: 10_000,
  ...over,
});
const withCookie = (req: Request, cookie: string) => new Request(req, { headers: { ...Object.fromEntries(req.headers), cookie } });

let ctx: Awaited<ReturnType<typeof setupStore>>;
beforeEach(async () => {
  ctx = await setupStore();
  vi.mocked(sendTelegram).mockReset();
  vi.mocked(sendTelegram).mockResolvedValue({ ok: true });
  process.env.SESSION_SECRET = "s".repeat(40);
});
afterEach(async () => {
  delete process.env.SESSION_SECRET;
  await ctx.cleanup();
});

async function customer(email = "sita@example.com") {
  await getStore().createCustomer({ id: "C-1", email, name: "Sita", phone: "", verified: true, sv: 0, createdAt: new Date().toISOString() });
  return `${CUSTOMER_COOKIE}=${await createCustomerSession("C-1", 0)}`;
}

describe("POST /api/orders with an account", () => {
  it("attaches the logged-in customer's id from the session cookie and the order shows in their history", async () => {
    const cookie = await customer();
    const res = await POST(withCookie(post("/api/orders", body()), cookie));
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect((await ctx.store.getOrder(id))!.customerId).toBe("C-1");
    expect((await ctx.store.listOrdersForCustomer("C-1")).map((o) => o.id)).toEqual([id]);
  });
  it("ignores a customerId sent in the body (zod strips it; never trusted)", async () => {
    const res = await POST(post("/api/orders", body({ customerId: "C-victim", customer: { ...body().customer, customerId: "C-victim" } })));
    expect(res.status).toBe(201);
    const { id } = await res.json();
    expect((await ctx.store.getOrder(id))!).not.toHaveProperty("customerId");
    // ...also when logged in as someone else
    const cookie = await customer();
    const res2 = await POST(withCookie(post("/api/orders", body({ customerId: "C-victim" })), cookie));
    expect((await ctx.store.getOrder((await res2.json()).id))!.customerId).toBe("C-1");
  });
  it("a stale, tampered or garbage session silently places a guest order (checkout never fails because of auth)", async () => {
    const good = await customer();
    await ctx.store.updateCustomer(0, { ...(await ctx.store.getCustomerById("C-1"))!, sv: 5 }); // session version moved on
    for (const cookie of [good, `${CUSTOMER_COOKIE}=garbage`, `${CUSTOMER_COOKIE}=${(await createCustomerSession("C-gone", 0))}`]) {
      const res = await POST(withCookie(post("/api/orders", body()), cookie));
      expect(res.status).toBe(201);
      expect((await ctx.store.getOrder((await res.json()).id))!).not.toHaveProperty("customerId");
    }
  });
  it("a store error while reading the session still places the order as a guest", async () => {
    const cookie = await customer();
    vi.spyOn(ctx.store, "getCustomerById").mockRejectedValue(new Error("db down"));
    const res = await POST(withCookie(post("/api/orders", body()), cookie));
    expect(res.status).toBe(201);
    expect((await ctx.store.getOrder((await res.json()).id))!).not.toHaveProperty("customerId");
  });
  it("guest checkout is unchanged: same stored shape as before, no customerId key at all", async () => {
    const res = await POST(post("/api/orders", body()));
    const order = (await ctx.store.getOrder((await res.json()).id))!;
    expect(Object.keys(order).sort()).toEqual(
      ["address", "area", "createdAt", "delivery", "deliveryDate", "deliveryQuote", "email", "id", "items", "lang", "name", "payment", "phone", "status", "subtotal", "telegramSent"].sort(),
    );
  });
  it("the public order view carries no personal data and no account id", async () => {
    const cookie = await customer();
    const { id } = await (await POST(withCookie(post("/api/orders", body()), cookie))).json();
    const json = JSON.stringify(toOrderView((await ctx.store.getOrder(id))!));
    for (const secret of ["C-1", "customerId", "sita@example.com", "9812345678", "Chauthe", "Sita"]) expect(json).not.toContain(secret);
  });
});
