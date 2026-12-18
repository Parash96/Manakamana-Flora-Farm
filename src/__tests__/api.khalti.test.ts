import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as placeOrder } from "@/app/api/orders/route";
import { GET as ret } from "@/app/api/payments/khalti/return/route";
import { POST as start } from "@/app/api/payments/khalti/start/route";
import { sendTelegram } from "@/lib/telegram";
import type { Order } from "@/data/types";
import { post, setupStore, tomorrowNepal } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
const tg = vi.mocked(sendTelegram);
const SITE = "https://shop.example";

function orderBody(payment: string, unitPrice = 100) {
  return {
    lines: [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice }],
    customer: { name: "Sita Rai", phone: "9812345678", email: "sita@example.com", address: "Chauthe", area: "Pokhara", deliveryDate: tomorrowNepal(), payment, notes: "" },
    lang: "ne",
    hp: "",
    elapsedMs: 10_000,
  };
}

let ctx: Awaited<ReturnType<typeof setupStore>>;
let counter = 0;
let lookup: (pidx: string) => Response | Promise<Response>;
let initiate: () => Response | Promise<Response>;
const json = (status: number, b: unknown) => new Response(JSON.stringify(b), { status });
const done = (pidx: string, over: Record<string, unknown> = {}) => json(200, { pidx, total_amount: 20000, status: "Completed", transaction_id: "TXN1", fee: 0, refunded: false, ...over });
let calls: Array<{ url: string; body: Record<string, unknown> }>;

beforeEach(async () => {
  vi.stubEnv("SITE_URL", SITE);
  vi.stubEnv("KHALTI_ENV", "test");
  vi.stubEnv("KHALTI_SECRET_KEY", "test-secret");
  ctx = await setupStore();
  tg.mockReset();
  tg.mockResolvedValue({ ok: true });
  counter = 0;
  calls = [];
  initiate = () => {
    counter++;
    return json(200, { pidx: `PIDX${counter}`, payment_url: `https://test-pay.khalti.com/?pidx=PIDX${counter}`, expires_in: 1800 });
  };
  lookup = (p) => done(p);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      calls.push({ url, body });
      return url.endsWith("/epayment/initiate/") ? initiate() : lookup(String(body.pidx));
    }),
  );
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await ctx.cleanup();
});

async function khaltiOrder(): Promise<{ order: Order; pidx: string }> {
  const res = await placeOrder(post("/api/orders", orderBody("Khalti")));
  expect(res.status).toBe(201);
  const j = await res.json();
  const order = (await ctx.store.getOrder(j.id))!;
  return { order, pidx: order.khalti!.pidxs[0] };
}
const back = (q: string) => new Request(`http://localhost/api/payments/khalti/return?${q}`);
const loc = (r: Response) => r.headers.get("location");

describe("POST /api/orders with Khalti", () => {
  it("initiates server-side (amount in paisa, urls from SITE_URL), saves the order pending, returns only the payment url", async () => {
    const res = await placeOrder(post("/api/orders", orderBody("Khalti")));
    const j = await res.json();
    expect(j.khalti).toEqual({ paymentUrl: "https://test-pay.khalti.com/?pidx=PIDX1" });
    expect(JSON.stringify(j)).not.toContain("test-secret");
    const order = (await ctx.store.getOrder(j.id))!;
    expect(order.paymentStatus).toBe("pending");
    expect(order.khalti).toMatchObject({ env: "test", attempts: 1, pidxs: ["PIDX1"] });
    expect(calls[0].url).toBe("https://dev.khalti.com/api/v2/epayment/initiate/");
    expect(calls[0].body).toMatchObject({
      amount: 20000,
      purchase_order_id: `${order.id}-1`,
      return_url: `${SITE}/api/payments/khalti/return?oid=${order.id}`,
      website_url: SITE,
      customer_info: { name: "Sita Rai", phone: "9812345678", email: "sita@example.com" },
    });
  });

  it("other methods never touch Khalti", async () => {
    const j = await (await placeOrder(post("/api/orders", orderBody("Cash on Delivery")))).json();
    expect(j.khalti).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it("when Khalti is not configured it stays the old arranged-over-WhatsApp option: no payment state, no flags", async () => {
    vi.stubEnv("KHALTI_SECRET_KEY", "");
    const j = await (await placeOrder(post("/api/orders", orderBody("Khalti")))).json();
    expect(j.id).toMatch(/^MFF-/);
    expect(j.khalti).toBeUndefined();
    expect(j.khaltiUnavailable).toBeUndefined();
    expect(j.waUrl === null || typeof j.waUrl === "string").toBe(true);
    const order = (await ctx.store.getOrder(j.id))!;
    expect(order.payment).toBe("Khalti");
    expect(order.paymentStatus).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it("production without KHALTI_ENV fails closed to the same legacy behaviour", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("KHALTI_ENV", "");
    const j = await (await placeOrder(post("/api/orders", orderBody("Khalti")))).json();
    expect(j.khalti).toBeUndefined();
    expect((await ctx.store.getOrder(j.id))!.paymentStatus).toBeUndefined();
  });

  it("configured but Khalti refuses: the order is saved and flagged unavailable (401 never leaks)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    initiate = () => json(401, { detail: "Invalid token.", status_code: 401 });
    const res = await placeOrder(post("/api/orders", orderBody("Khalti")));
    const j = await res.json();
    expect(res.status).toBe(201);
    expect(j.khaltiUnavailable).toBe(true);
    expect(j.khalti).toBeUndefined();
    expect((await ctx.store.getOrder(j.id))!.paymentStatus).toBe("pending");
  });

  it("rejects an order under Rs 10 up front, without saving it", async () => {
    const p = (await ctx.store.getProductById("p1"))!;
    await ctx.store.upsertProduct({ ...p, options: p.options.map((o) => (o.key === "pot-big" ? { ...o, price: 4 } : o)) });
    const body = orderBody("Khalti", 4);
    body.lines[0].qty = 1;
    const res = await placeOrder(post("/api/orders", body));
    expect(res.status).toBe(422);
    expect((await res.json()).errors.payment).toBe("khalti-min");
    expect(await ctx.store.listOrders()).toHaveLength(0);
    expect(calls).toHaveLength(0);
    // not configured: the legacy path accepts it
    vi.stubEnv("KHALTI_SECRET_KEY", "");
    expect((await placeOrder(post("/api/orders", body, "4.4.4.4"))).status).toBe(201);
  });
});

describe("GET /api/payments/khalti/return", () => {
  it("marks paid only after Khalti's lookup says Completed with our amount, then alerts Telegram", async () => {
    const { order, pidx } = await khaltiOrder();
    tg.mockClear();
    const res = await ret(back(`oid=${order.id}&pidx=${pidx}&status=Completed&amount=20000`));
    expect(res.status).toBe(303);
    expect(loc(res)).toBe(`${SITE}/ne/order/${order.id}?payment=success`);
    const got = (await ctx.store.getOrder(order.id))!;
    expect(got.paymentStatus).toBe("paid");
    expect(got.khalti).toMatchObject({ transactionId: "TXN1", env: "test" });
    expect(got.khalti!.paidAt).toBeTruthy();
    expect(tg).toHaveBeenCalledTimes(1);
    expect(tg.mock.calls[0][0]).toContain("TXN1");
    // repeat hit is idempotent: still success, nothing rewritten, no second alert
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=success");
    expect(await ctx.store.getOrder(order.id)).toEqual(got);
    expect(tg).toHaveBeenCalledTimes(1);
  });

  it("concurrent returns alert Telegram exactly once", async () => {
    const { order, pidx } = await khaltiOrder();
    tg.mockClear();
    const rs = await Promise.all([1, 2, 3].map(() => ret(back(`oid=${order.id}&pidx=${pidx}`))));
    rs.forEach((r) => expect(loc(r)).toContain("payment=success"));
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("paid");
    expect(tg).toHaveBeenCalledTimes(1);
  });

  it("never trusts the query string: status=Completed in the URL does nothing when Khalti says otherwise", async () => {
    const { order, pidx } = await khaltiOrder();
    lookup = (p) => json(200, { pidx: p, total_amount: 20000, status: "Initiated", transaction_id: null, refunded: false });
    const res = await ret(back(`oid=${order.id}&pidx=${pidx}&status=Completed&amount=20000&purchase_order_id=x`));
    expect(loc(res)).toContain("payment=pending");
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("an amount mismatch in Khalti's answer is failed, not paid", async () => {
    const { order, pidx } = await khaltiOrder();
    lookup = (p) => done(p, { total_amount: 1000 });
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=failed");
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("looks up only pidxs we issued for this order: a foreign pidx is never queried", async () => {
    const { order, pidx } = await khaltiOrder();
    calls.length = 0;
    lookup = (p) => json(200, { pidx: p, status: "Initiated", total_amount: 20000 });
    await ret(back(`oid=${order.id}&pidx=SOMEONE-ELSES`));
    expect(calls.map((c) => c.body.pidx)).toEqual([pidx]);
    // and another order's pidx cannot pay this order
    const other = await khaltiOrder();
    calls.length = 0;
    lookup = (p) => (p === other.pidx ? done(p) : json(200, { pidx: p, status: "Initiated", total_amount: 20000 }));
    await ret(back(`oid=${order.id}&pidx=${other.pidx}`));
    expect(calls.map((c) => c.body.pidx)).toEqual([pidx]);
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("maps cancel / expiry to failed and writes nothing", async () => {
    const { order, pidx } = await khaltiOrder();
    lookup = (p) => json(400, { pidx: p, total_amount: 20000, status: "User canceled", transaction_id: null, refunded: false });
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}&status=User%20canceled`)))).toBe(`${SITE}/ne/order/${order.id}?payment=failed`);
    lookup = (p) => json(400, { pidx: p, status: "Expired" });
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=failed");
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("unreachable lookup = pending; bad key = unavailable; unconfigured = unavailable", async () => {
    const { order, pidx } = await khaltiOrder();
    lookup = () => Promise.reject(new DOMException("t", "TimeoutError"));
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=pending");
    vi.spyOn(console, "error").mockImplementation(() => {});
    lookup = () => json(401, { detail: "Invalid token." });
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=unavailable");
    vi.stubEnv("KHALTI_SECRET_KEY", "");
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=unavailable");
  });

  it("a refund reported later keeps the order paid, sets the note flag once and alerts once", async () => {
    const { order, pidx } = await khaltiOrder();
    await ret(back(`oid=${order.id}&pidx=${pidx}`));
    tg.mockClear();
    lookup = (p) => json(200, { pidx: p, total_amount: 20000, status: "Refunded", transaction_id: "TXN1", refunded: true });
    expect(loc(await ret(back(`oid=${order.id}&pidx=${pidx}`)))).toContain("payment=success");
    const got = (await ctx.store.getOrder(order.id))!;
    expect(got).toMatchObject({ paymentStatus: "paid", khalti: { refunded: true, transactionId: "TXN1" } });
    expect(tg).toHaveBeenCalledTimes(1);
    const n = calls.length;
    await ret(back(`oid=${order.id}&pidx=${pidx}`));
    expect(calls).toHaveLength(n); // flagged: no more lookups
    expect(tg).toHaveBeenCalledTimes(1);
  });

  it("ignores bad ids, legacy orders and non-Khalti orders", async () => {
    expect(loc(await ret(back("oid=//evil.example&pidx=x")))).toBe(`${SITE}/`);
    expect(loc(await ret(back("pidx=x")))).toBe(`${SITE}/`);
    const cod = await (await placeOrder(post("/api/orders", orderBody("Cash on Delivery"), "9.9.9.9"))).json();
    expect(loc(await ret(back(`oid=${cod.id}&pidx=x`)))).toBe(`${SITE}/`);
  });

  it("is rate limited: after 60 hits it stops calling Khalti and shows pending", async () => {
    const { order, pidx } = await khaltiOrder();
    lookup = (p) => json(200, { pidx: p, status: "Pending", total_amount: 20000 });
    const hit = () => new Request(`http://localhost/api/payments/khalti/return?oid=${order.id}&pidx=${pidx}`, { headers: { "x-forwarded-for": "5.5.5.5" } });
    calls.length = 0;
    for (let i = 0; i < 60; i++) await ret(hit());
    expect(calls).toHaveLength(60);
    expect(loc(await ret(hit()))).toContain("payment=pending");
    expect(calls).toHaveLength(60);
  });
});

describe("POST /api/payments/khalti/start", () => {
  const startReq = (orderId: unknown, ip?: string) => post("/api/payments/khalti/start", { orderId }, ip);

  it("issues a new attempt once earlier ones are definitely unpaid, returning only the payment url", async () => {
    const { order, pidx } = await khaltiOrder();
    lookup = (p) => json(400, { pidx: p, status: "User canceled", total_amount: 20000 });
    const j = await (await start(startReq(order.id))).json();
    expect(j).toEqual({ paymentUrl: "https://test-pay.khalti.com/?pidx=PIDX2" });
    expect((await ctx.store.getOrder(order.id))!.khalti).toMatchObject({ attempts: 2, pidxs: [pidx, "PIDX2"] });
    expect(calls.at(-1)!.body.purchase_order_id).toBe(`${order.id}-2`);
  });

  it("a bad key (401) is unavailable (503), not pending, and no new attempt is made", async () => {
    const { order } = await khaltiOrder();
    vi.spyOn(console, "error").mockImplementation(() => {});
    lookup = () => json(401, { detail: "Invalid token." });
    expect((await start(startReq(order.id))).status).toBe(503);
    expect((await ctx.store.getOrder(order.id))!.khalti!.attempts).toBe(1);
  });

  it("marks paid instead of opening a second payment when an earlier attempt completed", async () => {
    const { order } = await khaltiOrder();
    expect(await (await start(startReq(order.id))).json()).toEqual({ paid: true });
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("paid");
    expect(calls.filter((c) => c.url.endsWith("/initiate/"))).toHaveLength(1);
  });

  it("returns pending while an earlier attempt is pending or Khalti is unreachable; no new attempt", async () => {
    const { order } = await khaltiOrder();
    lookup = (p) => json(200, { pidx: p, status: "Initiated", total_amount: 20000 });
    expect(await (await start(startReq(order.id))).json()).toEqual({ pending: true });
    lookup = () => Promise.reject(new DOMException("t", "TimeoutError"));
    expect(await (await start(startReq(order.id))).json()).toEqual({ pending: true });
    expect((await ctx.store.getOrder(order.id))!.khalti!.attempts).toBe(1);
  });

  it("checks only the newest 3 attempts and stops at 10 (409)", async () => {
    const { order } = await khaltiOrder();
    await ctx.store.setPayment(order.id, { khalti: { env: "test", pidxs: ["a", "b", "c", "d", "e"], attempts: 6 } });
    lookup = (p) => json(400, { pidx: p, status: "Expired" });
    calls.length = 0;
    expect((await start(startReq(order.id))).status).toBe(200);
    expect(calls.filter((c) => c.url.endsWith("/lookup/"))).toHaveLength(3);
    await ctx.store.setPayment(order.id, { khalti: { env: "test", pidxs: [], attempts: 10 } });
    expect((await start(startReq(order.id))).status).toBe(409);
  });

  it("404s for unknown, malformed, non-Khalti and legacy orders; 503 when unconfigured", async () => {
    const cod = await (await placeOrder(post("/api/orders", orderBody("Cash on Delivery"), "9.9.9.9"))).json();
    expect((await start(startReq("MFF-20200101-0001"))).status).toBe(404);
    expect((await start(startReq("x"))).status).toBe(404);
    expect((await start(startReq(cod.id))).status).toBe(404);
    vi.stubEnv("KHALTI_SECRET_KEY", "");
    const legacy = await (await placeOrder(post("/api/orders", orderBody("Khalti"), "8.8.8.8"))).json();
    expect((await start(startReq(legacy.id))).status).toBe(503);
    vi.stubEnv("KHALTI_SECRET_KEY", "test-secret");
    expect((await start(startReq(legacy.id))).status).toBe(404); // saved without payment state
    const { order } = await khaltiOrder();
    vi.stubEnv("KHALTI_ENV", "");
    vi.stubEnv("NODE_ENV", "production");
    expect((await start(startReq(order.id))).status).toBe(503);
  });

  it("is rate limited", async () => {
    const { order } = await khaltiOrder();
    lookup = (p) => json(200, { pidx: p, status: "Pending", total_amount: 20000 });
    let last = 200;
    for (let i = 0; i < 11; i++) last = (await start(startReq(order.id, "7.7.7.7"))).status;
    expect(last).toBe(429);
  });
});
