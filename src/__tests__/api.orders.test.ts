import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orders/route";
import { sendTelegram } from "@/lib/telegram";
import { post, setupStore, tomorrowNepal } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
const tg = vi.mocked(sendTelegram);

function body(over: Record<string, unknown> = {}, customer: Record<string, unknown> = {}, lines?: unknown[]) {
  return {
    lines: lines ?? [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 100 }],
    customer: {
      name: "Sita Rai",
      phone: "9812345678",
      email: "",
      address: "Chauthe",
      area: "Pokhara",
      deliveryDate: tomorrowNepal(),
      payment: "Cash on Delivery",
      notes: "",
      ...customer,
    },
    lang: "en",
    hp: "",
    elapsedMs: 10_000,
    ...over,
  };
}

let ctx: Awaited<ReturnType<typeof setupStore>>;
beforeEach(async () => {
  ctx = await setupStore();
  tg.mockReset();
  tg.mockResolvedValue({ ok: true });
});
afterEach(() => ctx.cleanup());

describe("POST /api/orders", () => {
  it("saves a valid order, alerts Telegram once, returns 201", async () => {
    const res = await POST(post("/api/orders", body()));
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.id).toMatch(/^MFF-\d{8}-\d{4}$/);
    expect(j.message).toContain(j.id);
    expect(j.waUrl).toBeNull(); // default settings have no whatsapp? see next test
    const orders = await ctx.store.listOrders();
    expect(orders).toHaveLength(1);
    expect(orders[0].phone).toBe("+9779812345678");
    expect(orders[0].items[0]).toMatchObject({ name: "Rose", optionLabel: "Big pot", unitPrice: 100, lineTotal: 200 });
    expect(orders[0].telegramSent).toBe(true);
    expect(tg).toHaveBeenCalledTimes(1);
    expect(tg.mock.calls[0][0]).toContain(j.id);
  });

  it("returns a waUrl when settings have a WhatsApp number, null when blank", async () => {
    const s = await ctx.store.getSettings();
    await ctx.store.saveSettings({ ...s, whatsapp: "9779812345678" });
    const j = await (await POST(post("/api/orders", body()))).json();
    expect(j.waUrl).toMatch(/^https:\/\/wa\.me\/9779812345678\?text=/);
    await ctx.store.saveSettings({ ...s, whatsapp: "" });
    const r2 = await POST(post("/api/orders", body(), "9.9.9.9"));
    expect(r2.status).toBe(201);
    expect((await r2.json()).waUrl).toBeNull();
  });

  it("409 with a price notice when client price is lower; saves nothing", async () => {
    const res = await POST(
      post("/api/orders", body({}, {}, [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 1, unitPrice: 1 }])),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).notices).toEqual([{ productId: "p1", optionKey: "pot-big", kind: "price" }]);
    expect(await ctx.store.listOrders()).toHaveLength(0);
    expect(tg).not.toHaveBeenCalled();
  });

  it("409 for an out-of-stock option", async () => {
    const res = await POST(
      post("/api/orders", body({}, {}, [{ productId: "p2", slug: "tulip", optionKey: "pot-big", qty: 1, unitPrice: 200 }])),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).notices[0].kind).toBe("out-of-stock");
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });

  it("409 for a size key the plant no longer has (removed or renamed away); saves nothing", async () => {
    const res = await POST(
      post("/api/orders", body({}, {}, [{ productId: "p1", slug: "rose", optionKey: "ghost-size", qty: 1, unitPrice: 100 }])),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).notices).toEqual([{ productId: "p1", optionKey: "ghost-size", kind: "out-of-stock" }]);
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });

  it("409 returns the re-priced lines: server price, out-of-stock line omitted, extra fields stripped", async () => {
    const res = await POST(
      post(
        "/api/orders",
        body({}, {}, [
          { productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 9999, foo: "bar" },
          { productId: "p2", slug: "tulip", optionKey: "pot-big", qty: 1, unitPrice: 200 },
          { productId: "p2", slug: "tulip", optionKey: "bag-small", qty: 1, unitPrice: 200 },
        ]),
      ),
    );
    expect(res.status).toBe(409);
    const j = await res.json();
    expect(j.lines).toEqual([
      { productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 100 },
      { productId: "p2", slug: "tulip", optionKey: "bag-small", qty: 1, unitPrice: 200 },
    ]);
    expect(j.lines[0]).not.toHaveProperty("foo");
    expect(j.notices.map((n: { kind: string }) => n.kind).sort()).toEqual(["out-of-stock", "price"]);
  });

  it("422 for missing phone", async () => {
    const res = await POST(post("/api/orders", body({}, { phone: "" })));
    expect(res.status).toBe(422);
    expect((await res.json()).errors.phone).toBeTruthy();
  });

  it("422 for an invalid email, a past date, bad area and empty lines", async () => {
    const r1 = await POST(post("/api/orders", body({}, { email: "nope" })));
    expect(r1.status).toBe(422);
    expect((await r1.json()).errors.email).toBeTruthy();
    const r2 = await POST(post("/api/orders", body({}, { deliveryDate: "2020-01-01" })));
    expect((await r2.json()).errors.deliveryDate).toBeTruthy();
    const r3 = await POST(post("/api/orders", body({}, { area: "Mars" })));
    expect((await r3.json()).errors.area).toBeTruthy();
    const r4 = await POST(post("/api/orders", body({}, {}, [])));
    expect((await r4.json()).errors.lines).toBeTruthy();
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });

  it("202 and nothing saved when the honeypot is filled or the form was filled too fast", async () => {
    const r1 = await POST(post("/api/orders", body({ hp: "bot" })));
    expect(r1.status).toBe(202);
    expect(await r1.json()).toEqual({ id: null });
    const r2 = await POST(post("/api/orders", body({ elapsedMs: 500 })));
    expect(r2.status).toBe(202);
    expect(await ctx.store.listOrders()).toHaveLength(0);
    expect(tg).not.toHaveBeenCalled();
  });

  it("elapsedMs 5000 saves regardless of client clock; 1000 gives 202; a missing elapsedMs is not a bot", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() - 3 * 3600_000); // server clock far from any client clock
    try {
      expect((await POST(post("/api/orders", body({ elapsedMs: 5000 })))).status).toBe(201);
    } finally {
      vi.useRealTimers();
    }
    expect((await POST(post("/api/orders", body({ elapsedMs: 1000 })))).status).toBe(202);
    const { elapsedMs: _omit, ...noField } = body();
    expect((await POST(post("/api/orders", noField))).status).toBe(201);
    expect(await ctx.store.listOrders()).toHaveLength(2);
  });

  it("413 for an oversized body (header or not); 422 for an over-long productId", async () => {
    const big = { ...body(), pad: "x".repeat(70_000) };
    expect((await POST(post("/api/orders", big))).status).toBe(413);
    const noHeader = new Request("http://localhost/api/orders", { method: "POST", body: JSON.stringify(big) });
    expect((await POST(noHeader)).status).toBe(413);
    const long = "p".repeat(65);
    const res = await POST(
      post("/api/orders", body({}, {}, [{ productId: long, slug: "x", optionKey: "pot-big", qty: 1, unitPrice: 1 }])),
    );
    expect(res.status).toBe(422);
    expect((await res.json()).errors.lines).toBeTruthy();
  });

  it("429 on the 6th order from one IP within an hour", async () => {
    for (let i = 0; i < 5; i++) expect((await POST(post("/api/orders", body()))).status).toBe(201);
    const res = await POST(post("/api/orders", body()));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "too-many" });
    expect((await POST(post("/api/orders", body(), "5.5.5.5"))).status).toBe(201);
  });

  it("a 422 does not consume rate-limit quota", async () => {
    for (let i = 0; i < 8; i++) expect((await POST(post("/api/orders", body({}, { name: "" })))).status).toBe(422);
    for (let i = 0; i < 5; i++) expect((await POST(post("/api/orders", body()))).status).toBe(201);
    expect((await POST(post("/api/orders", body()))).status).toBe(429);
  });

  it("still returns 201 with telegramSent=false when Telegram fails or throws", async () => {
    tg.mockResolvedValueOnce({ ok: false });
    expect((await POST(post("/api/orders", body()))).status).toBe(201);
    tg.mockRejectedValueOnce(new Error("boom"));
    expect((await POST(post("/api/orders", body()))).status).toBe(201);
    const orders = await ctx.store.listOrders();
    expect(orders).toHaveLength(2);
    expect(orders.every((o) => o.telegramSent === false)).toBe(true);
  });

  it("400 for malformed JSON", async () => {
    const res = await POST(post("/api/orders", "{nope"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad-json" });
  });
});
