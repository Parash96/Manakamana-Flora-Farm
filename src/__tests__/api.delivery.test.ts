import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as quote } from "@/app/api/delivery/quote/route";
import { POST as placeOrder } from "@/app/api/orders/route";
import { PLANT_OPTIONS } from "@/data/types";
import { sendTelegram } from "@/lib/telegram";
import { post, setupStore, tomorrowNepal, TEST_PIN } from "./api.helpers";
import { makeProduct } from "./fixtures";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => ({ ok: true })) }));

let ctx: Awaited<ReturnType<typeof setupStore>>;
const osrm = (metres: number | "down") =>
  vi.fn(async (u: RequestInfo | URL) => {
    if (!String(u).includes("project-osrm.org")) return new Response("{}");
    if (metres === "down") throw new Error("timeout");
    return new Response(JSON.stringify({ code: "Ok", routes: [{ distance: metres }] }));
  });

beforeEach(async () => {
  ctx = await setupStore();
  await ctx.store.upsertProduct(
    makeProduct({
      id: "soil",
      slug: "soil",
      name: "Soil",
      category: "supplies",
      options: [
        { key: "25-kg", label: { en: "25 kg bag", ne: "२५ केजी" }, price: 900, inStock: true, load: "heavy" },
        { key: "untagged", label: { en: "Pack", ne: "प्याक" }, price: 100, inStock: true },
        { key: "tool", label: { en: "Trowel", ne: "कोदालो" }, price: 100, inStock: true, load: "none" },
      ],
    }),
  );
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await ctx.cleanup();
});

const q = (body: unknown, ip = "5.5.5.5") => quote(post("/api/delivery/quote", body, ip));
const item = (productId: string, optionKey: string, qty: number) => ({ productId, optionKey, qty });

describe("POST /api/delivery/quote", () => {
  it("bike cart: vehicle, reason, km (0.1) and fee from OSRM", async () => {
    const f = osrm(4249);
    vi.stubGlobal("fetch", f);
    const res = await q({ ...TEST_PIN, items: [item("p1", "bag-small", 2)] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ vehicle: "bike", reason: "Bike", distanceKm: 4.2, fee: 155, routed: true });
    expect(String(f.mock.calls[0][0])).toContain("router.project-osrm.org/route/v1/driving/84.019,28.1928;");
  });
  it("car cart from stored tags (big pot heavy; soil bag heavy)", async () => {
    vi.stubGlobal("fetch", osrm(5000));
    expect(await (await q({ ...TEST_PIN, items: [item("p1", "pot-big", 2)] })).json()).toMatchObject({ vehicle: "car", reason: "Car: 2 big pots", fee: 450 });
    expect(await (await q({ ...TEST_PIN, items: [item("soil", "25-kg", 1)] })).json()).toMatchObject({ vehicle: "car", reason: "Car: 1 25 kg bag" });
  });
  it("5 small pots is a car, 4 is a bike; none-tagged items never count; untagged supply counts as small", async () => {
    vi.stubGlobal("fetch", osrm(1000));
    expect((await (await q({ ...TEST_PIN, items: [item("p1", "pot-small", 4)] })).json()).vehicle).toBe("bike");
    expect((await (await q({ ...TEST_PIN, items: [item("p1", "pot-small", 5)] })).json()).vehicle).toBe("car");
    expect((await (await q({ ...TEST_PIN, items: [item("soil", "tool", 50)] })).json()).vehicle).toBe("bike");
    expect((await (await q({ ...TEST_PIN, items: [item("soil", "untagged", 11)] })).json()).vehicle).toBe("car");
  });
  it("uses owner-edited rates", async () => {
    vi.stubGlobal("fetch", osrm(2000));
    await ctx.store.saveSettings({ ...(await ctx.store.getSettings()), delivery: { bike: { base: 100, perKm: 50 }, car: { base: 1, perKm: 1 } } });
    expect((await (await q({ ...TEST_PIN, items: [item("p1", "bag-small", 1)] })).json()).fee).toBe(200);
  });
  it("falls back to straight-line x 1.3 when routing is down, routed:false", async () => {
    vi.stubGlobal("fetch", osrm("down"));
    const j = await (await q({ ...TEST_PIN, items: [item("p1", "bag-small", 1)] })).json();
    expect(j.routed).toBe(false);
    expect(j.distanceKm).toBeGreaterThan(0);
  });
  it("422 outside Pokhara without calling the routing service", async () => {
    const f = osrm(1000);
    vi.stubGlobal("fetch", f);
    const res = await q({ lat: 27.97, lng: 84.27, items: [item("p1", "bag-small", 1)] });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "outside" });
    expect(f).not.toHaveBeenCalled();
  });
  it("422 for bad coordinates, empty or oversized items", async () => {
    expect((await q({ lat: "x", lng: 84, items: [item("p1", "bag-small", 1)] })).status).toBe(422);
    expect((await q({ lat: null, lng: 84, items: [item("p1", "bag-small", 1)] })).status).toBe(422);
    expect((await q({ ...TEST_PIN, items: [] })).status).toBe(422);
    expect((await q({ ...TEST_PIN, items: Array.from({ length: 51 }, () => item("p1", "bag-small", 1)) })).status).toBe(422);
  });
  it("rate limits per IP (600/hour, its own bucket: orders are not affected)", async () => {
    vi.stubGlobal("fetch", osrm(1000));
    for (let i = 0; i < 600; i++) expect((await q({ ...TEST_PIN, items: [item("p1", "bag-small", 1)] }, "7.7.7.7")).status).toBe(200);
    expect((await q({ ...TEST_PIN, items: [item("p1", "bag-small", 1)] }, "7.7.7.7")).status).toBe(429);
    // The same IP can still place an order.
    expect((await place(orderBody(), "7.7.7.7")).status).toBe(201);
  });
});

function orderBody(over: Record<string, unknown> = {}, lines?: unknown[]) {
  return {
    lines: lines ?? [{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 100 }],
    customer: { name: "Sita Rai", phone: "9812345678", email: "", address: "Chauthe", area: "Pokhara", deliveryDate: tomorrowNepal(), payment: "Cash on Delivery", notes: "" },
    lang: "en", hp: "", elapsedMs: 10_000, ...over,
  };
}
const place = (body: unknown, ip = "8.8.8.8") => placeOrder(post("/api/orders", body, ip));

describe("POST /api/orders delivery", () => {
  it("stores the server-computed quote and the total includes it", async () => {
    vi.stubGlobal("fetch", osrm(4249));
    const res = await place(orderBody({ quotedFee: 155 }));
    expect(res.status).toBe(201);
    const o = (await ctx.store.listOrders())[0];
    expect(o.deliveryQuote).toEqual({ fee: 155, vehicle: "bike", reason: "Bike", distanceKm: 4.2, lat: TEST_PIN.lat, lng: TEST_PIN.lng, routed: true });
    expect(o.subtotal).toBe(200);
  });
  it("vehicle comes from stored options, not the client (client price/tag claims are ignored)", async () => {
    vi.stubGlobal("fetch", osrm(1000));
    const res = await place(orderBody({}, [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 1, unitPrice: 100, load: "none" }]));
    expect(res.status).toBe(201);
    expect((await ctx.store.listOrders())[0].deliveryQuote!.vehicle).toBe("car");
  });
  it("422 pin without a pin, with a malformed pin, and outside Pokhara; saves nothing", async () => {
    vi.stubGlobal("fetch", osrm(1000));
    const noPin = { ...orderBody(), pin: undefined };
    const r1 = await place(JSON.stringify({ ...noPin, pin: undefined }));
    expect(r1.status).toBe(422);
    expect((await r1.json()).errors.pin).toBeTruthy();
    const r2 = await place(orderBody({ pin: { lat: "a", lng: 1 } }));
    expect(r2.status).toBe(422);
    const r3 = await place(orderBody({ pin: { lat: 27.97, lng: 84.27 } }));
    expect(r3.status).toBe(422);
    expect((await r3.json()).errors.pin).toBe("outside");
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });
  it("409 with the fresh quote when the shown fee no longer matches (fee drift); saves nothing", async () => {
    vi.stubGlobal("fetch", osrm("down")); // order falls back to straight line while the quote had road distance
    const res = await place(orderBody({ quotedFee: 99995 }));
    expect(res.status).toBe(409);
    const j = await res.json();
    expect(j.deliveryQuote).toMatchObject({ vehicle: "bike", routed: false });
    expect(j.notices).toBeUndefined();
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });
  it("the owner's alert (CallMeBot, mocked) carries phone, wa.me link, map pin, vehicle, delivery line and total", async () => {
    vi.stubEnv("CALLMEBOT_PHONE", "+9779800000000");
    vi.stubEnv("CALLMEBOT_APIKEY", "KEY");
    const f = osrm(5000);
    vi.stubGlobal("fetch", f);
    const res = await place(orderBody({}, [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 100 }]));
    expect(res.status).toBe(201);
    await vi.waitFor(() => expect(f.mock.calls.some((c) => String(c[0]).includes("api.callmebot.com"))).toBe(true));
    const text = new URL(String(f.mock.calls.find((c) => String(c[0]).includes("api.callmebot.com"))![0])).searchParams.get("text")!;
    expect(text).toContain("+9779812345678");
    expect(text).toContain("https://wa.me/9779812345678");
    expect(text).toContain("google.com/maps?q=28.2096,83.9856");
    expect(text).toContain("Car: 2 big pots");
    expect(text).toContain("Delivery: Rs. 450");
    expect(text).toContain("Total: Rs. 650");
    vi.unstubAllEnvs();
  });
  it("no quotedFee is accepted (server number wins)", async () => {
    vi.stubGlobal("fetch", osrm(3000));
    expect((await place(orderBody())).status).toBe(201);
  });
});

void PLANT_OPTIONS;
