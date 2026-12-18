import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseStore } from "@/data/supabaseStore";
import { makeProduct } from "./fixtures";

type Filter = { op: "eq" | "gte" | "lt" | "is"; col: string; val: unknown };

/** Minimal in-memory fake of the supabase-js query builder. */
function fakeClient() {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const seq: Record<string, number> = {};
  const rpcCalls: Array<[string, unknown]> = [];
  const t = (n: string) => (tables[n] ??= []);
  const pk = (n: string) => (n === "settings" ? "id" : n === "rate_hits" ? "__none" : "id");

  function from(table: string) {
    let mode: "select" | "update" | "delete" = "select";
    let patch: Record<string, unknown> = {};
    let head = false;
    let orderBy: { col: string; asc: boolean } | null = null;
    const filters: Filter[] = [];
    const get = (r: Record<string, unknown>, col: string): unknown => {
      const [head, ...rest] = col.split(/->>?/);
      let v: unknown = r[head];
      for (const k of rest) v = (v as Record<string, unknown> | undefined)?.[k];
      return rest.length && v != null ? String(v) : v;
    };
    const match = (r: Record<string, unknown>) =>
      filters.every((f) =>
        f.op === "is" ? get(r, f.col) == null : f.op === "eq" ? get(r, f.col) === f.val : f.op === "gte" ? String(r[f.col]) >= String(f.val) : String(r[f.col]) < String(f.val),
      );
    const exec = () => {
      let rows = t(table).filter(match);
      if (mode === "delete") {
        tables[table] = t(table).filter((r) => !match(r));
        return { data: null, error: null };
      }
      if (mode === "update") {
        rows.forEach((r) => Object.assign(r, patch));
        return { data: rows.map((r) => ({ id: r.id })), error: null };
      }
      if (orderBy) {
        const { col, asc } = orderBy;
        rows = [...rows].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
      }
      return head ? { data: null, count: rows.length, error: null } : { data: rows, error: null };
    };
    const b: Record<string, unknown> = {
      select(_c?: string, o?: { head?: boolean }) { head = !!o?.head; return b; },
      eq(col: string, val: unknown) { filters.push({ op: "eq", col, val }); return b; },
      gte(col: string, val: unknown) { filters.push({ op: "gte", col, val }); return b; },
      lt(col: string, val: unknown) { filters.push({ op: "lt", col, val }); return b; },
      is(col: string, val: unknown) { filters.push({ op: "is", col, val }); return b; },
      order(col: string, o: { ascending: boolean }) { orderBy = { col, asc: o.ascending }; return b; },
      maybeSingle() { const r = exec(); return Promise.resolve({ data: (r.data as unknown[] | null)?.[0] ?? null, error: null }); },
      insert(row: Record<string, unknown>) { t(table).push({ ...row }); return Promise.resolve({ error: null }); },
      upsert(row: Record<string, unknown>) {
        const k = pk(table);
        const i = t(table).findIndex((r) => r[k] === row[k]);
        if (i >= 0) t(table)[i] = { ...row }; else t(table).push({ ...row });
        return Promise.resolve({ error: null });
      },
      update(p: Record<string, unknown>) { mode = "update"; patch = p; return b; },
      delete() { mode = "delete"; return b; },
      then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { return Promise.resolve(exec()).then(res, rej); },
    };
    return b;
  }
  const client = {
    from,
    rpc(name: string, args: { p_day: string }) {
      rpcCalls.push([name, args]);
      seq[args.p_day] = (seq[args.p_day] ?? 0) + 1;
      return Promise.resolve({ data: seq[args.p_day], error: null });
    },
  };
  return { client: client as unknown as SupabaseClient, tables, rpcCalls };
}

describe("SupabaseStore (mocked client)", () => {
  it("round-trips products and maps setStock", async () => {
    const { client, tables } = fakeClient();
    const s = new SupabaseStore(client);
    await s.upsertProduct(makeProduct());
    expect(tables.products[0]).toMatchObject({ id: "p1", slug: "rose", category: "perennials" });
    expect((await s.getProduct("rose"))?.id).toBe("p1");
    await s.setStock("p1", "pot-big", false);
    const p = (await s.getProductById("p1"))!;
    expect(p.options.find((o) => o.key === "pot-big")!.inStock).toBe(false);
    expect(p.options.find((o) => o.key === "pot-small")!.inStock).toBe(true);
    expect(await s.setStock("nope", null, false)).toBeNull();
    await s.deleteProduct("p1");
    expect(await s.listProducts()).toEqual([]);
  });

  it("createOrder uses next_order_seq with the Nepal day key", async () => {
    const { client, rpcCalls } = fakeClient();
    const s = new SupabaseStore(client);
    const base = {
      name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu" as const, deliveryDate: "d",
      payment: "eSewa" as const, items: [], subtotal: 0, delivery: "by-distance" as const,
      status: "new" as const, telegramSent: false, lang: "en" as const,
    };
    const o1 = await s.createOrder(base, new Date("2026-12-13T18:20:00Z"));
    const o2 = await s.createOrder(base, new Date("2026-12-13T18:21:00Z"));
    expect(rpcCalls[0]).toEqual(["next_order_seq", { p_day: "20261214" }]);
    expect([o1.id, o2.id]).toEqual(["MFF-20261214-0001", "MFF-20261214-0002"]);
    await s.setOrderStatus(o1.id, "delivered");
    await s.markTelegram("order", o1.id, true);
    const list = await s.listOrders();
    expect(list.find((o) => o.id === o1.id)).toMatchObject({ status: "delivered", telegramSent: true });
  });

  it("getOrder and setPayment keep paid final", async () => {
    const { client } = fakeClient();
    const s = new SupabaseStore(client);
    const base = {
      name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu" as const, deliveryDate: "d",
      payment: "eSewa" as const, items: [], subtotal: 200, delivery: "by-distance" as const,
      status: "new" as const, telegramSent: false, lang: "en" as const,
      paymentStatus: "pending" as const, esewa: { env: "test" as const, uuids: ["u1"], attempts: 1 },
    };
    const o = await s.createOrder(base, new Date("2026-12-13T18:20:00Z"));
    expect(await s.getOrder("nope")).toBeNull();
    await s.setPayment(o.id, { paymentStatus: "paid", esewa: { env: "test", uuids: [], attempts: 0, refId: "R1", paidAt: "t" } });
    await s.setPayment(o.id, { paymentStatus: "failed", esewa: { env: "test", uuids: ["u2"], attempts: 2, refId: "X" } });
    expect(await s.getOrder(o.id)).toMatchObject({ paymentStatus: "paid", esewa: { refId: "R1", uuids: ["u1", "u2"], attempts: 2 } });
  });

  it("a stale admin write cannot undo a payment that landed in between (compare-and-set + retry)", async () => {
    const { client } = fakeClient();
    const s = new SupabaseStore(client);
    const other = new SupabaseStore(client);
    const o = await s.createOrder(
      {
        name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu", deliveryDate: "d", payment: "eSewa", items: [], subtotal: 200,
        delivery: "by-distance", status: "new", telegramSent: false, lang: "en", paymentStatus: "pending", esewa: { env: "test", uuids: ["u1"], attempts: 1 },
      },
      new Date("2026-12-13T18:20:00Z"),
    );
    const orig = s.getOrder.bind(s);
    let first = true;
    s.getOrder = async (id: string) => {
      const stale = await orig(id);
      if (first) {
        first = false;
        await other.setPayment(id, { paymentStatus: "paid", esewa: { env: "test", uuids: ["u2"], attempts: 2, refId: "R" } });
      }
      return stale;
    };
    await s.setOrderStatus(o.id, "delivered");
    expect(await other.getOrder(o.id)).toMatchObject({ status: "delivered", paymentStatus: "paid", esewa: { refId: "R", uuids: ["u1", "u2"] } });
  });

  it("two concurrent attempts both keep their uuid", async () => {
    const { client } = fakeClient();
    const a = new SupabaseStore(client);
    const b = new SupabaseStore(client);
    const o = await a.createOrder(
      {
        name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu", deliveryDate: "d", payment: "eSewa", items: [], subtotal: 200,
        delivery: "by-distance", status: "new", telegramSent: false, lang: "en", paymentStatus: "pending", esewa: { env: "test", uuids: ["u1"], attempts: 1 },
      },
      new Date("2026-12-13T18:20:00Z"),
    );
    const orig = a.getOrder.bind(a);
    let first = true;
    a.getOrder = async (id: string) => {
      const stale = await orig(id);
      if (first) {
        first = false;
        await b.setPayment(id, { esewa: { env: "test", uuids: ["u2"], attempts: 2 } });
      }
      return stale;
    };
    await a.setPayment(o.id, { esewa: { env: "test", uuids: ["u2b"], attempts: 2 } });
    expect((await a.getOrder(o.id))!.esewa!.uuids).toEqual(["u1", "u2", "u2b"]);
  });

  it("two concurrent Khalti attempts both keep their pidx, and a stale write cannot undo paid", async () => {
    const { client } = fakeClient();
    const a = new SupabaseStore(client);
    const b = new SupabaseStore(client);
    const o = await a.createOrder(
      {
        name: "A", phone: "+9779812345678", address: "x", area: "Kathmandu", deliveryDate: "d", payment: "Khalti", items: [], subtotal: 200,
        delivery: "by-distance", status: "new", telegramSent: false, lang: "en", paymentStatus: "pending", khalti: { env: "test", pidxs: ["k1"], attempts: 1 },
      },
      new Date("2026-12-13T18:20:00Z"),
    );
    const orig = a.getOrder.bind(a);
    let first = true;
    a.getOrder = async (id: string) => {
      const stale = await orig(id);
      if (first) {
        first = false;
        await b.setPayment(id, { khalti: { env: "test", pidxs: ["k2"], attempts: 2 } });
      }
      return stale;
    };
    await a.setPayment(o.id, { khalti: { env: "test", pidxs: ["k2b"], attempts: 2 } });
    expect((await a.getOrder(o.id))!.khalti!.pidxs).toEqual(["k1", "k2", "k2b"]);

    const c = new SupabaseStore(client);
    const orig2 = c.getOrder.bind(c);
    let again = true;
    c.getOrder = async (id: string) => {
      const stale = await orig2(id);
      if (again) {
        again = false;
        await b.setPayment(id, { paymentStatus: "paid", khalti: { env: "test", pidxs: [], attempts: 0, transactionId: "T" } });
      }
      return stale;
    };
    await c.setOrderStatus(o.id, "delivered");
    expect(await b.getOrder(o.id)).toMatchObject({ status: "delivered", paymentStatus: "paid", khalti: { transactionId: "T" } });
  });

  it("settings default and round-trip; hit limits", async () => {
    const { client } = fakeClient();
    const s = new SupabaseStore(client);
    const d = await s.getSettings();
    expect(d.faq).toEqual([]);
    await s.saveSettings({ ...d, phone: "01-555" });
    expect((await s.getSettings()).phone).toBe("01-555");
    const now = new Date("2026-12-13T06:00:00Z");
    for (let i = 0; i < 5; i++) expect(await s.hit("b", 5, 3600_000, now)).toBe(true);
    expect(await s.hit("b", 5, 3600_000, now)).toBe(false);
  });
});
