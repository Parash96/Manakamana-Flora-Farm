// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalStore } from "@/data/localStore";
import { SupabaseStore } from "@/data/supabaseStore";
import type { DataStore } from "@/data/store";
import type { Customer, Order } from "@/data/types";
import { CustomerStorageMissing } from "@/data/helpers";
import { fakeClient } from "./fakeSupabase";

const NOW = new Date("2026-12-22T10:00:00Z");
const cust = (over: Partial<Customer> = {}): Customer => ({ id: "C1", email: "a@x.co", name: "A", phone: "", passwordHash: "scrypt$a$b", verified: false, sv: 0, createdAt: NOW.toISOString(), ...over });
const order = (over: Partial<Order> = {}): Omit<Order, "id" | "createdAt"> => ({
  name: "L", phone: "9812345678", email: "a@x.co", address: "x", area: "Pokhara", deliveryDate: "2027-01-01", payment: "Cash on Delivery",
  items: [], subtotal: 100, delivery: "by-distance", status: "new", telegramSent: true, lang: "en", ...over,
});

const makers: Array<[string, () => Promise<{ store: DataStore; done: () => Promise<void>; raw?: ReturnType<typeof fakeClient> }>]> = [
  ["local", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "mff-cust-"));
    return { store: new LocalStore({ dir }), done: () => rm(dir, { recursive: true, force: true }) };
  }],
  ["supabase (fake)", async () => {
    const raw = fakeClient();
    return { store: new SupabaseStore(raw.client), done: async () => {}, raw };
  }],
];

describe.each(makers)("customer storage: %s", (_name, make) => {
  let store: DataStore;
  let done: () => Promise<void>;
  let raw: ReturnType<typeof fakeClient> | undefined;
  beforeEach(async () => ({ store, done, raw } = await make()));
  afterEach(() => done());

  it("creates a customer once per email and once per Google id; reads by id, email and google sub", async () => {
    expect(await store.createCustomer(cust())).toBe(true);
    expect(await store.createCustomer(cust({ id: "C2" }))).toBe(false); // same email
    expect(await store.createCustomer(cust({ id: "C3", email: "g@x.co", googleSub: "sub" }))).toBe(true);
    expect(await store.createCustomer(cust({ id: "C4", email: "h@x.co", googleSub: "sub" }))).toBe(false); // same Google id
    expect((await store.getCustomerById("C1"))!.email).toBe("a@x.co");
    expect((await store.getCustomerByEmail("a@x.co"))!.id).toBe("C1");
    expect((await store.getCustomerByGoogleSub("sub"))!.id).toBe("C3");
    expect(await store.getCustomerByEmail("zzz@x.co")).toBeNull();
    expect((await store.listCustomers()).map((c) => c.id).sort()).toEqual(["C1", "C3"]);
  });

  it("updates with compare-and-set on rev: a stale writer loses", async () => {
    await store.createCustomer(cust());
    expect(await store.updateCustomer(0, cust({ name: "B", sv: 1 }))).toBe(true);
    expect(await store.updateCustomer(0, cust({ name: "STALE" }))).toBe(false);
    const cur = (await store.getCustomerById("C1"))!;
    expect(cur).toMatchObject({ name: "B", sv: 1, rev: 1, email: "a@x.co" });
    expect(await store.updateCustomer(1, { ...cur, googleSub: "s1" })).toBe(true);
    expect((await store.getCustomerByGoogleSub("s1"))!.id).toBe("C1");
  });

  it("tokens: consumed exactly once, purpose-bound, expiring, and bulk-deletable", async () => {
    await store.createCustomer(cust());
    const future = new Date(NOW.getTime() + 3600_000);
    await store.createCustomerToken({ hash: "h1", customerId: "C1", purpose: "reset", expiresAt: future });
    await store.createCustomerToken({ hash: "h2", customerId: "C1", purpose: "verify", expiresAt: future });
    expect(await store.customerTokenValid("h1", "reset", NOW)).toBe(true);
    expect(await store.customerTokenValid("h1", "verify", NOW)).toBe(false);
    expect(await store.customerTokenValid("h1", "reset", new Date(future.getTime() + 1))).toBe(false);
    expect(await store.consumeCustomerToken("h1", "verify", NOW)).toBeNull(); // wrong purpose, still there
    expect(await store.customerTokenValid("h1", "reset", NOW)).toBe(true);
    const [a, b] = await Promise.all([store.consumeCustomerToken("h1", "reset", NOW), store.consumeCustomerToken("h1", "reset", NOW)]);
    expect([a, b].filter(Boolean)).toEqual(["C1"]); // exactly one winner
    expect(await store.consumeCustomerToken("h1", "reset", NOW)).toBeNull();
    expect(await store.consumeCustomerToken("h2", "verify", new Date(future.getTime() + 1))).toBeNull(); // expired
    await store.createCustomerToken({ hash: "h3", customerId: "C1", purpose: "reset", expiresAt: future });
    await store.deleteCustomerTokens("C1", "reset");
    expect(await store.customerTokenValid("h3", "reset", NOW)).toBe(false);
    expect(await store.customerTokenValid("h2", "verify", NOW)).toBe(true); // other purpose untouched
  });

  it("listOrdersForCustomer: only that customer's, newest first", async () => {
    const o1 = await store.createOrder(order({ customerId: "C1" }), new Date("2026-12-20T05:00:00Z"));
    const o2 = await store.createOrder(order({ customerId: "C1" }), new Date("2026-12-21T05:00:00Z"));
    await store.createOrder(order({ customerId: "C2" }), new Date("2026-12-21T06:00:00Z"));
    await store.createOrder(order(), new Date("2026-12-21T07:00:00Z"));
    expect((await store.listOrdersForCustomer("C1")).map((o) => o.id)).toEqual([o2.id, o1.id]);
    expect(await store.listOrdersForCustomer("nobody")).toEqual([]);
  });

  it("finds unlinked orders by email case-insensitively (wildcards in the address are literal) and links them once", async () => {
    const a = await store.createOrder(order({ email: "A@X.co" }), NOW);
    await store.createOrder(order({ email: "a_x.co@x.co" }), NOW);
    await store.createOrder(order({ email: "b@x.co" }), NOW);
    await store.createOrder(order({ email: "a@x.co", customerId: "C9" }), NOW);
    await store.createOrder(order({ email: undefined }), NOW);
    expect((await store.listUnlinkedOrdersByEmail("a@x.co")).map((o) => o.id)).toEqual([a.id]);
    expect((await store.listUnlinkedOrdersByEmail("a_x.co@x.co")).map((o) => o.email)).toEqual(["a_x.co@x.co"]);
    expect((await store.listUnlinkedOrdersByEmail("%")).length).toBe(0);
    expect(await store.linkOrder(a.id, "C1")).toBe(true);
    expect(await store.linkOrder(a.id, "C1")).toBe(true); // already mine
    expect(await store.linkOrder(a.id, "C2")).toBe(false); // someone else's: untouched
    expect((await store.getOrder(a.id))!.customerId).toBe("C1");
    expect(await store.linkOrder("MFF-20200101-0001", "C1")).toBe(false);
  });

  it("linking does not disturb other order fields", async () => {
    const o = await store.createOrder(order(), NOW);
    await store.setOrderStatus(o.id, "confirmed");
    await store.linkOrder(o.id, "C1");
    expect(await store.getOrder(o.id)).toMatchObject({ status: "confirmed", customerId: "C1", subtotal: 100 });
  });
});

describe("supabase specifics", () => {
  it("keeps email and google_sub in real columns and the rest in data; a 23505 race is 'already registered'", async () => {
    const raw = fakeClient();
    const store = new SupabaseStore(raw.client);
    await store.createCustomer(cust({ googleSub: "s" }));
    const row = raw.tables.customers[0] as { email: string; google_sub: string; data: Record<string, unknown> };
    expect(row.email).toBe("a@x.co");
    expect(row.google_sub).toBe("s");
    expect(row.data).toMatchObject({ name: "A", verified: false, sv: 0, rev: 0 });
    expect(row.data).not.toHaveProperty("email");
    expect(await store.createCustomer(cust({ id: "C2" }))).toBe(false);
  });
  it("a missing table (42P01 / PGRST205) is a CustomerStorageMissing, not a silent empty result", async () => {
    for (const code of ["42P01", "PGRST205"]) {
      const err = { code, message: "relation does not exist" };
      const failing = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: err }) }) }) }) };
      const store = new SupabaseStore(failing as never);
      await expect(store.getCustomerByEmail("a@x.co")).rejects.toBeInstanceOf(CustomerStorageMissing);
    }
  });
});
