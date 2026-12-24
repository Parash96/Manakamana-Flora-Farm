import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as placeOrder } from "@/app/api/orders/route";
import { GET as success } from "@/app/api/payments/esewa/success/route";
import { GET as failure } from "@/app/api/payments/esewa/failure/route";
import { POST as start } from "@/app/api/payments/esewa/start/route";
import { esewaSign, getEsewaConfig } from "@/lib/esewa";
import { startAttempt } from "@/lib/esewaFlow";
import { sendTelegram } from "@/lib/telegram";
import type { Order } from "@/data/types";
import { enableManualEsewa, post, setupStore, tomorrowNepal } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("@/lib/mail", () => ({ sendMail: vi.fn().mockResolvedValue({ ok: true }) }));
// Routing is fixed (no network, no fetch calls to count). Most tests here are about eSewa amounts, so delivery is free
// in them; the last test sets real rates.
vi.mock("@/lib/roadDistance", async (orig) => ({ ...(await orig<typeof import("@/lib/roadDistance")>()), roadDistanceKm: async () => ({ km: 5, routed: true }) }));
const tg = vi.mocked(sendTelegram);
const KEY = "8gBm/:&EnhH.1/q";
const SITE = "https://shop.example";

function orderBody(payment: string) {
  return {
    lines: [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 100 }],
    customer: { name: "Sita Rai", phone: "9812345678", email: "", address: "Chauthe", area: "Pokhara", deliveryDate: tomorrowNepal(), payment, notes: "" },
    lang: "ne",
    hp: "",
    elapsedMs: 10_000,
  };
}

let ctx: Awaited<ReturnType<typeof setupStore>>;
let status: () => Promise<Response>;
const statusJson = (b: unknown) => () => Promise.resolve(new Response(JSON.stringify(b), { status: 200 }));

beforeEach(async () => {
  vi.stubEnv("SITE_URL", SITE);
  vi.stubEnv("ESEWA_ENV", "test");
  vi.stubEnv("ESEWA_PRODUCT_CODE", "");
  vi.stubEnv("ESEWA_SECRET_KEY", "");
  ctx = await setupStore();
  await ctx.store.saveSettings({ ...(await ctx.store.getSettings()), delivery: { bike: { base: 0, perKm: 0 }, car: { base: 0, perKm: 0 } } });
  tg.mockReset();
  tg.mockResolvedValue({ ok: true });
  status = statusJson({ status: "NOT_FOUND" });
  vi.stubGlobal("fetch", vi.fn(() => status()));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await ctx.cleanup();
});

/** Places an eSewa order (subtotal 200) and returns it plus the transaction_uuid issued. */
async function esewaOrder(): Promise<{ order: Order; uuid: string; fields: Record<string, string> }> {
  const res = await placeOrder(post("/api/orders", orderBody("eSewa")));
  expect(res.status).toBe(201);
  const j = await res.json();
  const order = (await ctx.store.getOrder(j.id))!;
  return { order, uuid: j.esewa.fields.transaction_uuid, fields: j.esewa.fields };
}

async function payload(uuid: string, over: Record<string, unknown> = {}, signWith = KEY) {
  const obj: Record<string, unknown> = {
    transaction_code: "0LD5CEH",
    status: "COMPLETE",
    total_amount: "200.0",
    transaction_uuid: uuid,
    product_code: "EPAYTEST",
    signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names",
    ...over,
  };
  const names = String(obj.signed_field_names).split(",");
  obj.signature = await esewaSign(names.map((n) => `${n}=${obj[n]}`).join(","), signWith);
  return btoa(JSON.stringify(obj));
}
const ret = (path: string, q: string) => new Request(`http://localhost${path}?${q}`);
const successReq = (data: string) => ret("/api/payments/esewa/success", `data=${encodeURIComponent(data)}`);
const loc = (r: Response) => r.headers.get("location");

describe("POST /api/orders with eSewa", () => {
  it("returns signed eSewa fields only for eSewa, and saves the order pending", async () => {
    const cod = await (await placeOrder(post("/api/orders", orderBody("Cash on Delivery")))).json();
    expect(cod.esewa).toBeUndefined();
    expect((await ctx.store.getOrder(cod.id))!.paymentStatus).toBeUndefined();

    const { order, uuid, fields } = await esewaOrder();
    expect(order.paymentStatus).toBe("pending");
    expect(order.esewa).toMatchObject({ env: "test", attempts: 1, uuids: [uuid] });
    expect(uuid).toMatch(new RegExp(`^${order.id}-1-[0-9a-f]{6}$`));
    expect(fields).toMatchObject({
      amount: "200",
      tax_amount: "0",
      total_amount: "200",
      product_service_charge: "0",
      product_delivery_charge: "0",
      product_code: "EPAYTEST",
      success_url: `${SITE}/api/payments/esewa/success`,
      failure_url: `${SITE}/api/payments/esewa/failure?oid=${order.id}`,
      signed_field_names: "total_amount,transaction_uuid,product_code",
    });
    expect(fields.signature).toBe(await esewaSign(`total_amount=200,transaction_uuid=${uuid},product_code=EPAYTEST`, KEY));
  });

  it("saves a manual-payment order (no gateway state, no esewaUnavailable) when live keys are missing", async () => {
    vi.stubEnv("ESEWA_ENV", "live");
    await enableManualEsewa(ctx.store);
    const j = await (await placeOrder(post("/api/orders", orderBody("eSewa")))).json();
    expect(j.id).toMatch(/^MFF-/);
    expect(j.esewa).toBeUndefined();
    expect(j.esewaUnavailable).toBeUndefined();
    const saved = (await ctx.store.getOrder(j.id))!;
    expect(saved.payment).toBe("eSewa");
    expect(saved.paymentStatus).toBeUndefined();
    expect(saved.esewa).toBeUndefined();
  });
});

describe("eSewa with nothing set up", () => {
  it("is refused (422 on payment, nothing saved) when there is no gateway and no QR/ID", async () => {
    vi.stubEnv("ESEWA_ENV", "live");
    const res = await placeOrder(post("/api/orders", orderBody("eSewa")));
    expect(res.status).toBe(422);
    expect((await res.json()).errors).toHaveProperty("payment");
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });
});

describe("eSewa charges the order total (plants + delivery)", () => {
  const quote = { fee: 150, vehicle: "bike" as const, reason: "Bike", distanceKm: 3, lat: 28.2, lng: 84, routed: true };
  it("signs subtotal + fee, accepts a return for that total and rejects one for plants only", async () => {
    const { order: plain } = await esewaOrder();
    const order = await ctx.store.createOrder({ ...(plain as Omit<Order, "id" | "createdAt">), deliveryQuote: quote, paymentStatus: "pending" }, new Date());
    const form = await startAttempt(order, getEsewaConfig()!, SITE);
    expect(form.fields.total_amount).toBe("350");
    const uuid = form.fields.transaction_uuid;
    const fresh = (await ctx.store.getOrder(order.id))!;

    const plantsOnly = await success(successReq(await payload(uuid, { total_amount: "200.0" })));
    expect(loc(plantsOnly)).toContain("payment=failed");

    status = statusJson({ status: "COMPLETE", total_amount: "350.0", ref_id: "R1", transaction_uuid: uuid });
    const ok = await success(successReq(await payload(uuid, { total_amount: "350.0" })));
    expect(loc(ok)).toContain("payment=success");
    expect((await ctx.store.getOrder(fresh.id))!.paymentStatus).toBe("paid");
    expect(tg.mock.calls.at(-1)![0]).toContain("Rs. 350");
  });
});

describe("GET /api/payments/esewa/success", () => {
  it("marks the order paid only after eSewa's status API says COMPLETE, then alerts Telegram", async () => {
    const { order, uuid } = await esewaOrder();
    tg.mockClear();
    status = statusJson({ status: "COMPLETE", total_amount: "200.0", ref_id: "0LD5CEH", transaction_uuid: uuid });
    const res = await success(successReq(await payload(uuid)));
    expect(res.status).toBe(303);
    expect(loc(res)).toBe(`${SITE}/ne/order/${order.id}?payment=success`);
    const got = (await ctx.store.getOrder(order.id))!;
    expect(got.paymentStatus).toBe("paid");
    expect(got.esewa).toMatchObject({ refId: "0LD5CEH", env: "test" });
    expect(got.esewa!.paidAt).toBeTruthy();
    expect(tg).toHaveBeenCalledTimes(1);
    expect(tg.mock.calls[0][0]).toContain("0LD5CEH");
  });

  it("is idempotent: a repeat hit redirects to success without asking eSewa again", async () => {
    const { order, uuid } = await esewaOrder();
    status = statusJson({ status: "COMPLETE", total_amount: "200.0", ref_id: "R" });
    await success(successReq(await payload(uuid)));
    const f = vi.fn(() => status());
    vi.stubGlobal("fetch", f);
    tg.mockClear();
    const res = await success(successReq(await payload(uuid)));
    expect(loc(res)).toContain("payment=success");
    expect(f).not.toHaveBeenCalled();
    expect(tg).not.toHaveBeenCalled();
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("paid");
  });

  it("does not mark paid when the data is validly signed but eSewa says NOT_FOUND (public sandbox key can be forged)", async () => {
    const { order, uuid } = await esewaOrder();
    status = statusJson({ status: "NOT_FOUND" });
    const res = await success(successReq(await payload(uuid)));
    expect(loc(res)).toBe(`${SITE}/ne/order/${order.id}?payment=failed`);
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("treats a status-API timeout as pending, not failed", async () => {
    const { order, uuid } = await esewaOrder();
    status = () => Promise.reject(new DOMException("t", "TimeoutError"));
    const res = await success(successReq(await payload(uuid)));
    expect(loc(res)).toContain("payment=pending");
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("rejects a tampered signature, wrong amount, wrong product code, unknown uuid and non-COMPLETE payloads", async () => {
    const { order, uuid } = await esewaOrder();
    status = statusJson({ status: "COMPLETE", total_amount: "200.0", ref_id: "R" });
    const bad = [
      await payload(uuid, {}, "wrong-key"),
      await payload(uuid, { total_amount: "20.0" }),
      await payload(uuid, { product_code: "NP-ES-OTHER" }),
      await payload(`${order.id}-1-ffffff`), // not an attempt we issued
      await payload(uuid, { status: "CANCELED" }),
    ];
    for (const data of bad) {
      const res = await success(successReq(data));
      expect(loc(res)).not.toContain("payment=success");
    }
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("never echoes query values into the redirect and sends junk home", async () => {
    for (const q of ["data=", "data=%00%00", "next=https://evil.example"]) {
      const res = await success(ret("/api/payments/esewa/success", q));
      expect(loc(res)).toBe(`${SITE}/`);
    }
  });
});

describe("GET /api/payments/esewa/failure", () => {
  it("redirects to the failed banner and writes nothing", async () => {
    const { order } = await esewaOrder();
    const res = await failure(ret("/api/payments/esewa/failure", `oid=${order.id}`));
    expect(loc(res)).toBe(`${SITE}/ne/order/${order.id}?payment=failed`);
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("pending");
  });

  it("leaves a paid order paid", async () => {
    const { order, uuid } = await esewaOrder();
    status = statusJson({ status: "COMPLETE", total_amount: "200.0", ref_id: "R" });
    await success(successReq(await payload(uuid)));
    const res = await failure(ret("/api/payments/esewa/failure", `oid=${order.id}`));
    expect(loc(res)).toContain("payment=success");
    expect((await ctx.store.getOrder(order.id))!.paymentStatus).toBe("paid");
  });

  it("shows failed (with retry) when the customer cancelled and eSewa's status API is unreachable", async () => {
    const { order } = await esewaOrder();
    status = () => Promise.reject(new DOMException("t", "TimeoutError"));
    expect(loc(await failure(ret("/api/payments/esewa/failure", `oid=${order.id}`)))).toContain("payment=failed");
  });

  it("copes with eSewa appending ?data= to a failure_url that has a query, and ignores bad ids", async () => {
    const { order } = await esewaOrder();
    const res = await failure(ret("/api/payments/esewa/failure", `oid=${order.id}?data=abc`));
    expect(loc(res)).toBe(`${SITE}/ne/order/${order.id}?payment=failed`);
    expect(loc(await failure(ret("/api/payments/esewa/failure", "oid=//evil.example")))).toBe(`${SITE}/`);
  });
});

describe("return handlers are rate limited (each hit is an outbound status call)", () => {
  it("falls back to pending / failed instead of calling eSewa after 60 hits", async () => {
    const { order, uuid } = await esewaOrder();
    const f = vi.fn(() => status());
    vi.stubGlobal("fetch", f);
    const hit = (path: string, q: string) => new Request(`http://localhost${path}?${q}`, { headers: { "x-forwarded-for": "5.5.5.5" } });
    const data = encodeURIComponent(await payload(uuid));
    for (let i = 0; i < 60; i++) await success(hit("/api/payments/esewa/success", `data=${data}`));
    expect(f).toHaveBeenCalledTimes(60);
    expect(loc(await success(hit("/api/payments/esewa/success", `data=${data}`)))).toContain("payment=pending");
    expect(loc(await failure(hit("/api/payments/esewa/failure", `oid=${order.id}`)))).toContain("payment=failed");
    expect(f).toHaveBeenCalledTimes(60);
  });
});

describe("POST /api/payments/esewa/start", () => {
  const startReq = (orderId: unknown, ip?: string) => post("/api/payments/esewa/start", { orderId }, ip);

  it("issues a new attempt with a fresh uuid and returns only action and fields", async () => {
    const { order, uuid } = await esewaOrder();
    const res = await start(startReq(order.id));
    const j = await res.json();
    expect(Object.keys(j).sort()).toEqual(["action", "fields"]);
    expect(j.fields.transaction_uuid).toMatch(new RegExp(`^${order.id}-2-`));
    expect(j.fields.transaction_uuid).not.toBe(uuid);
    expect((await ctx.store.getOrder(order.id))!.esewa).toMatchObject({ attempts: 2, uuids: [uuid, j.fields.transaction_uuid] });
  });

  it("marks the order paid instead of issuing a second form when an earlier attempt completed", async () => {
    const { order, uuid } = await esewaOrder();
    status = statusJson({ status: "COMPLETE", total_amount: "200.0", ref_id: "LOST" });
    const j = await (await start(startReq(order.id))).json();
    expect(j).toEqual({ paid: true });
    const got = (await ctx.store.getOrder(order.id))!;
    expect(got).toMatchObject({ paymentStatus: "paid" });
    expect(got.esewa!.uuids).toEqual([uuid]);
  });

  it("returns {pending:true} and no form while an earlier attempt is pending or eSewa is unreachable", async () => {
    const { order } = await esewaOrder();
    status = statusJson({ status: "PENDING" });
    expect(await (await start(startReq(order.id))).json()).toEqual({ pending: true });
    status = () => Promise.reject(new DOMException("t", "TimeoutError"));
    expect(await (await start(startReq(order.id))).json()).toEqual({ pending: true });
    expect((await ctx.store.getOrder(order.id))!.esewa!.attempts).toBe(1); // no new attempt was issued
  });

  it("checks only the newest 3 attempts and stops at 10 attempts (409)", async () => {
    const { order } = await esewaOrder();
    const uuids = Array.from({ length: 6 }, (_, i) => `${order.id}-${i + 2}-aaaaa${i}`);
    await ctx.store.setPayment(order.id, { esewa: { env: "test", uuids, attempts: 7 } });
    const f = vi.fn(() => status());
    vi.stubGlobal("fetch", f);
    expect((await start(startReq(order.id))).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
    await ctx.store.setPayment(order.id, { esewa: { env: "test", uuids: [], attempts: 10 } });
    expect((await start(startReq(order.id))).status).toBe(409);
  });

  it("404s for unknown, malformed and non-eSewa orders, and 503s when eSewa is unconfigured", async () => {
    const cod = await (await placeOrder(post("/api/orders", orderBody("Cash on Delivery"), "9.9.9.9"))).json();
    expect((await start(startReq("MFF-20200101-0001"))).status).toBe(404);
    expect((await start(startReq("x"))).status).toBe(404);
    expect((await start(startReq(cod.id))).status).toBe(404);
    const { order } = await esewaOrder();
    vi.stubEnv("ESEWA_ENV", "live");
    expect((await start(startReq(order.id))).status).toBe(503);
  });

  it("is rate limited", async () => {
    const { order } = await esewaOrder();
    let last = 200;
    for (let i = 0; i < 11; i++) last = (await start(startReq(order.id, "7.7.7.7"))).status;
    expect(last).toBe(429);
  });
});

describe("eSewa amount includes delivery", () => {
  it("asks eSewa for plants + delivery (2 big pots by car, 5 km: Rs 150 + 5 x 60)", async () => {
    await ctx.store.saveSettings({ ...(await ctx.store.getSettings()), delivery: { bike: { base: 50, perKm: 25 }, car: { base: 150, perKm: 60 } } });
    const { order, fields } = await esewaOrder();
    expect(order.deliveryQuote).toMatchObject({ fee: 450, vehicle: "car", distanceKm: 5 });
    expect(fields.total_amount).toBe("650");
  });
});
