import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCustomerSession } from "@/lib/customerSession";
import { canReportFor, readPlacedOrders, signPlacedOrders, withPlacedOrder } from "@/lib/placedOrders";

const id = (n: number) => `MFF-20261223-${String(n).padStart(4, "0")}`;
beforeEach(() => vi.stubEnv("SESSION_SECRET", "x".repeat(40)));
afterEach(() => vi.unstubAllEnvs());

describe("placedOrders cookie", () => {
  it("round-trips ids", async () => {
    expect(await readPlacedOrders(await signPlacedOrders([id(1), id(2)]))).toEqual([id(1), id(2)]);
  });
  it("rejects a cookie signed with another key", async () => {
    const t = await signPlacedOrders([id(1)]);
    vi.stubEnv("SESSION_SECRET", "y".repeat(40));
    expect(await readPlacedOrders(t)).toEqual([]);
  });
  it("rejects a customer-session token", async () => {
    const t = await createCustomerSession("c1", 1);
    expect(await readPlacedOrders(t)).toEqual([]);
  });
  it("keeps the 10 newest", async () => {
    let c: string | undefined;
    for (let i = 1; i <= 12; i++) c = await withPlacedOrder(c, id(i));
    const ids = await readPlacedOrders(c);
    expect(ids).toHaveLength(10);
    expect(ids[0]).toBe(id(12));
    expect(ids).not.toContain(id(1));
  });
  it("de-dupes", async () => {
    const c = await withPlacedOrder(await withPlacedOrder(undefined, id(1)), id(1));
    expect(await readPlacedOrders(c)).toEqual([id(1)]);
  });
  it("tampered value gives []", async () => {
    const t = await signPlacedOrders([id(1)]);
    expect(await readPlacedOrders(t.slice(0, -3) + "abc")).toEqual([]);
    expect(await readPlacedOrders("garbage")).toEqual([]);
  });
  it("is off without SESSION_SECRET", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    expect(await signPlacedOrders([id(1)])).toBe("");
    expect(await readPlacedOrders("anything")).toEqual([]);
  });
  it("canReportFor by cookie / by customer / false otherwise", () => {
    const o = { id: id(1), customerId: "c1" };
    expect(canReportFor(o, { placed: [id(1)] })).toBe(true);
    expect(canReportFor(o, { placed: [], customerId: "c1" })).toBe(true);
    expect(canReportFor(o, { placed: [id(2)], customerId: "c2" })).toBe(false);
    expect(canReportFor({ id: id(1) }, { placed: [] })).toBe(false);
  });
});
