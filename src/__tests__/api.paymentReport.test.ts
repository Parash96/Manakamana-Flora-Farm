import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as placeOrder } from "@/app/api/orders/route";
import { POST as report } from "@/app/api/orders/[id]/payment-report/route";
import { sendMail } from "@/lib/mail";
import { sendTelegram } from "@/lib/telegram";
import { enableManualEsewa, post, setupStore, tomorrowNepal } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("@/lib/mail", () => ({ sendMail: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("@/lib/roadDistance", async (orig) => ({ ...(await orig<typeof import("@/lib/roadDistance")>()), roadDistanceKm: async () => ({ km: 5, routed: true }) }));
const mail = vi.mocked(sendMail);
void sendTelegram;

const orderBody = (payment: string) => ({
  lines: [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 100 }],
  customer: { name: "Sita Rai", phone: "9812345678", email: "", address: "Chauthe", area: "Pokhara", deliveryDate: tomorrowNepal(), payment, notes: "" },
  lang: "en", hp: "", elapsedMs: 10_000,
});

let ctx: Awaited<ReturnType<typeof setupStore>>;
beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", "x".repeat(40));
  vi.stubEnv("OWNER_ALERT_EMAIL", "owner@example.com");
  // Live mode without merchant keys: no gateway, so eSewa orders take the manual (own ID/QR) path.
  vi.stubEnv("ESEWA_ENV", "live");
  vi.stubEnv("ESEWA_PRODUCT_CODE", "");
  vi.stubEnv("ESEWA_SECRET_KEY", "");
  ctx = await setupStore();
  await enableManualEsewa(ctx.store);
  mail.mockClear();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await ctx.cleanup();
});

async function place(payment = "eSewa", ip = "9.9.9.9") {
  const res = await placeOrder(post("/api/orders", orderBody(payment), ip));
  expect(res.status).toBe(201);
  const { id } = await res.json();
  await new Promise((r) => setTimeout(r, 20)); // let the new-order alert finish
  mail.mockClear();
  return { id, cookie: res.headers.get("set-cookie")!.split(";")[0] };
}
const send = (id: string, body: unknown, cookie?: string, ip = "1.1.1.1") => {
  const req = post(`/api/orders/${id}/payment-report`, body, ip);
  if (cookie) req.headers.set("cookie", cookie);
  return report(req, { params: Promise.resolve({ id }) });
};

describe("POST /api/orders/:id/payment-report", () => {
  it("accepts a code from the placing browser, normalises it, alerts the owner once, never marks paid", async () => {
    const { id, cookie } = await place();
    const res = await send(id, { code: " 0abc 123 " }, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, code: "0ABC123" });
    await vi.waitFor(() => expect(mail).toHaveBeenCalledTimes(1));
    expect(mail.mock.calls[0][0].subject).toMatch(new RegExp(`^Payment reported ${id} — `));
    expect(mail.mock.calls[0][0].text).toContain("Code: 0ABC123");
    const o = (await ctx.store.getOrder(id))!;
    expect(o.paymentReport?.code).toBe("0ABC123");
    expect(o.manualPayment).toBeUndefined();
    expect(o.paymentStatus).toBeUndefined();

    expect((await send(id, { code: "0abc123" }, cookie)).status).toBe(200); // repeat: ok, no new alert
    await new Promise((r) => setTimeout(r, 20));
    expect(mail).toHaveBeenCalledTimes(1);
  });

  it("403 without the cookie (another phone), 404 for unknown or malformed ids", async () => {
    const { id } = await place();
    expect((await send(id, { code: "ABC12345" })).status).toBe(403);
    expect((await send("MFF-20260101-9999", { code: "ABC12345" })).status).toBe(404);
    expect((await send("nonsense", { code: "ABC12345" })).status).toBe(404);
  });

  it("409 when COD or already marked paid or cancelled", async () => {
    const cod = await place("Cash on Delivery", "7.7.7.7");
    expect((await send(cod.id, { code: "ABC12345" }, cod.cookie)).status).toBe(409);
    const paid = await place("eSewa", "6.6.6.6");
    await ctx.store.setManualPayment(paid.id, true, new Date());
    expect((await send(paid.id, { code: "ABC12345" }, paid.cookie)).status).toBe(409);
    const c = await place("eSewa", "5.5.5.5");
    await ctx.store.setOrderStatus(c.id, "cancelled");
    expect((await send(c.id, { code: "ABC12345" }, c.cookie)).status).toBe(409);
  });

  it("400 for a bad code", async () => {
    const { id, cookie } = await place();
    for (const code of ["abc", "ABC-12345", 12345678, undefined]) expect((await send(id, { code }, cookie)).status).toBe(400);
  });

  it("429 after three different codes", async () => {
    const { id, cookie } = await place();
    for (const code of ["AAAAAA", "BBBBBB", "CCCCCC"]) expect((await send(id, { code }, cookie)).status).toBe(200);
    expect((await send(id, { code: "DDDDDD" }, cookie)).status).toBe(429);
  });

  it("429 per IP after 10 calls", async () => {
    const { id, cookie } = await place();
    for (let i = 0; i < 10; i++) await send(id, { code: "abc" }, cookie, "4.4.4.4");
    expect((await send(id, { code: "ABC12345" }, cookie, "4.4.4.4")).status).toBe(429);
  });

  it("still succeeds with no email recipient and no CallMeBot", async () => {
    vi.stubEnv("OWNER_ALERT_EMAIL", "");
    const { id, cookie } = await place();
    expect((await send(id, { code: "ABC12345" }, cookie)).status).toBe(200);
  });
});
