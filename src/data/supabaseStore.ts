import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { DataStore } from "./store";
import { applyPaymentReport, type ApplyReportResult } from "@/lib/paymentReport";
import { AdminStorageMissing, CustomerStorageMissing, revOf, sameEmail, applyManualPayment, applyPayment, applyStock, applyOptionPrices, applyStockDelta, defaultSettings, matchesFilter, sortProducts, tokenMatches } from "./helpers";
import { nepalDateKey, orderIdFor } from "@/lib/orderId";
import type { AdminCredentials, Customer, CustomerTokenPurpose, Lead, Order, OrderRange, Product, Settings } from "./types";

type Row<T> = { data: T };

function fail(op: string, error: { message: string } | null): void {
  if (error) throw new Error(`supabase ${op}: ${error.message}`);
}

export class SupabaseStore implements DataStore {
  constructor(private db: SupabaseClient) {}

  async listProducts(filter?: Parameters<DataStore["listProducts"]>[0]) {
    const { data, error } = await this.db.from("products").select("data");
    fail("listProducts", error);
    const all = ((data ?? []) as Row<Product>[]).map((r) => r.data);
    return sortProducts(all.filter((p) => matchesFilter(p, filter)));
  }

  private async findProduct(col: "slug" | "id", value: string): Promise<Product | null> {
    const { data, error } = await this.db.from("products").select("data").eq(col, value).maybeSingle();
    fail("getProduct", error);
    return (data as Row<Product> | null)?.data ?? null;
  }
  getProduct(slug: string) {
    return this.findProduct("slug", slug);
  }
  getProductById(id: string) {
    return this.findProduct("id", id);
  }

  async upsertProduct(p: Product) {
    const { error } = await this.db
      .from("products")
      .upsert({ id: p.id, slug: p.slug, category: p.category, sort_order: p.sortOrder, data: p });
    fail("upsertProduct", error);
    return p;
  }

  async deleteProduct(id: string) {
    const { error } = await this.db.from("products").delete().eq("id", id);
    fail("deleteProduct", error);
  }

  async setStock(id: string, optionKey: string | null, inStock: boolean) {
    const p = await this.getProductById(id);
    if (!p) return null;
    return this.upsertProduct(applyStock(p, optionKey, inStock));
  }

  async createOrder(o: Omit<Order, "id" | "createdAt">, now: Date) {
    const { data: n, error } = await this.db.rpc("next_order_seq", { p_day: nepalDateKey(now) });
    fail("next_order_seq", error);
    const order: Order = { ...o, id: orderIdFor(now, Number(n)), createdAt: now.toISOString() };
    const { error: e2 } = await this.db
      .from("orders")
      .insert({ id: order.id, created_at: order.createdAt, data: order });
    fail("createOrder", e2);
    return order;
  }

  async listOrders(range?: OrderRange) {
    let q = this.db.from("orders").select("data");
    if (range?.from) q = q.gte("created_at", range.from.toISOString());
    if (range?.to) q = q.lt("created_at", range.to.toISOString());
    const { data, error } = await q.order("created_at", { ascending: false });
    fail("listOrders", error);
    return ((data ?? []) as Row<Order>[]).map((r) => r.data);
  }

  /**
   * Read-compute-write with a compare-and-set on the payment fields and the seen/stock markers, retried: a concurrent payment write
   * (or an admin status write) can never be overwritten with a stale copy.
   */
  private async updateOrder(id: string, compute: (cur: Order) => Order) {
    for (let i = 0; i < 3; i++) {
      const cur = await this.getOrder(id);
      if (!cur) return;
      let q = this.db.from("orders").update({ data: compute(cur) }).eq("id", id);
      if (cur.esewa) q = q.eq("data->esewa->>attempts", String(cur.esewa.attempts));
      q = cur.paymentStatus ? q.eq("data->>paymentStatus", cur.paymentStatus) : q.is("data->>paymentStatus", null);
      // The owner's paid mark: a stale write can neither clear nor resurrect it.
      q = cur.manualPayment ? q.eq("data->manualPayment->>paidAt", cur.manualPayment.paidAt) : q.is("data->manualPayment->>paidAt", null);
      // The customer's payment report: two concurrent reports cannot both pass the 3-report limit.
      q = cur.paymentReport ? q.eq("data->paymentReport->>count", String(cur.paymentReport.count)).eq("data->paymentReport->>code", cur.paymentReport.code) : q.is("data->paymentReport->>count", null);
      // Also guard the admin-owned markers, so a write computed from a stale copy can never clear
      // seenAt / stockReturned / stockTaken (that would allow a second stock restore).
      q = cur.seenAt ? q.eq("data->>seenAt", cur.seenAt) : q.is("data->>seenAt", null);
      q = cur.stockReturned ? q.eq("data->>stockReturned", "true") : q.is("data->>stockReturned", null);
      if (!cur.stockTaken) q = q.is("data->>stockTaken", null);
      // Account linking: a write computed from a copy without an owner can never overwrite one that got an owner meanwhile.
      q = cur.customerId ? q.eq("data->>customerId", cur.customerId) : q.is("data->>customerId", null);
      const { data, error } = await q.select("id");
      fail("orders update", error);
      if ((data ?? []).length > 0) return;
    }
    throw new Error("supabase orders update: row kept changing, gave up");
  }

  private async patch<T extends { id: string }>(table: "orders" | "leads", id: string, change: Partial<T>) {
    if (table === "orders") return this.updateOrder(id, (cur) => ({ ...cur, ...(change as Partial<Order>) }));
    const { data, error } = await this.db.from(table).select("data").eq("id", id).maybeSingle();
    fail(`${table} read`, error);
    const cur = (data as Row<T> | null)?.data;
    if (!cur) return;
    const { error: e2 } = await this.db.from(table).update({ data: { ...cur, ...change } }).eq("id", id);
    fail(`${table} update`, e2);
  }

  async getOrder(id: string) {
    const { data, error } = await this.db.from("orders").select("data").eq("id", id).maybeSingle();
    fail("getOrder", error);
    return (data as Row<Order> | null)?.data ?? null;
  }

  async setPayment(id: string, patch: Parameters<DataStore["setPayment"]>[1]) {
    let moved = false;
    // compute runs again on every CAS retry; the value left by the last (successful) run is the truth.
    await this.updateOrder(id, (cur) => {
      const next = applyPayment(cur, patch);
      moved = cur.paymentStatus !== "paid" && next.paymentStatus === "paid";
      return next;
    });
    return moved;
  }

  async adjustStock(id: string, delta: number) {
    for (let i = 0; i < 5; i++) {
      const cur = await this.getProductById(id);
      if (!cur) return null;
      const next = applyStockDelta(cur, delta);
      if (next === cur) return { product: cur, applied: 0 };
      // Compare-and-set on the count we read: a concurrent order's decrement makes this match nothing, and we retry.
      const { data, error } = await this.db
        .from("products")
        .update({ data: next })
        .eq("id", id)
        .eq("data->>stockQty", String(cur.stockQty))
        .select("id");
      fail("adjustStock", error);
      if ((data ?? []).length > 0) return { product: next, applied: (next.stockQty ?? 0) - (cur.stockQty ?? 0) };
    }
    throw new Error("supabase adjustStock: row kept changing, gave up");
  }

  async setOptionPrices(changes: { id: string; prices: Record<string, number> }[]) {
    for (const c of changes) {
      for (let i = 0; i < 5; i++) {
        const cur = await this.getProductById(c.id);
        if (!cur) break;
        const next = applyOptionPrices(cur, c.prices);
        if (next === cur) break;
        // Compare-and-set on updatedAt (every product write bumps it), so a concurrent stock/admin write retries.
        const { data, error } = await this.db
          .from("products")
          .update({ data: next })
          .eq("id", c.id)
          .eq("data->>updatedAt", cur.updatedAt)
          .select("id");
        fail("setOptionPrices", error);
        if ((data ?? []).length > 0) break;
        if (i === 4) throw new Error("supabase setOptionPrices: row kept changing, gave up");
      }
    }
  }

  async setStockTaken(id: string, taken: { productId: string; qty: number }[]) {
    const cur = await this.getOrder(id);
    if (!cur || cur.stockTaken) return;
    await this.updateOrder(id, (o) => (o.stockTaken ? o : { ...o, stockTaken: taken }));
  }

  async markOrderSeen(id: string, at: Date) {
    const cur = await this.getOrder(id);
    if (!cur || cur.seenAt) return;
    await this.updateOrder(id, (o) => (o.seenAt ? o : { ...o, seenAt: at.toISOString() }));
  }

  async setManualPayment(id: string, paid: boolean, at: Date) {
    let result: Order | null = null;
    // compute runs again on every CAS retry; the value left by the last (successful) run is the truth.
    await this.updateOrder(id, (cur) => (result = applyManualPayment(cur, paid, at)));
    return result;
  }

  async applyPaymentReport(id: string, code: string, now: Date): Promise<ApplyReportResult> {
    let result: ApplyReportResult = { error: "not-found" };
    // Eligibility, the limit and the new report are computed from the row each CAS attempt sees; the last run is the truth.
    await this.updateOrder(id, (cur) => {
      const r = applyPaymentReport(cur, code, now);
      result = r.result;
      return r.next;
    });
    return result;
  }

  async claimStockReturn(id: string) {
    let claimed = false;
    await this.updateOrder(
      id,
      (o) => {
        claimed = !o.stockReturned;
        return claimed ? { ...o, stockReturned: true } : o;
      },
    );
    return claimed;
  }

  setOrderStatus(id: string, status: Order["status"]) {
    return this.patch<Order>("orders", id, { status });
  }

  markTelegram(kind: "order" | "lead", id: string, sent: boolean) {
    return kind === "order"
      ? this.patch<Order>("orders", id, { telegramSent: sent })
      : this.patch<Lead>("leads", id, { telegramSent: sent });
  }

  async createLead(l: Omit<Lead, "id" | "createdAt">, now: Date = new Date()) {
    const lead: Lead = { ...l, id: `L-${randomUUID()}`, createdAt: now.toISOString() };
    const { error } = await this.db.from("leads").insert({ id: lead.id, created_at: lead.createdAt, data: lead });
    fail("createLead", error);
    return lead;
  }

  async listLeads() {
    const { data, error } = await this.db.from("leads").select("data").order("created_at", { ascending: false });
    fail("listLeads", error);
    return ((data ?? []) as Row<Lead>[]).map((r) => r.data);
  }

  setLeadStatus(id: string, status: Lead["status"]) {
    return this.patch<Lead>("leads", id, { status });
  }

  async getSettings(): Promise<Settings> {
    const { data, error } = await this.db.from("settings").select("data").eq("id", 1).maybeSingle();
    fail("getSettings", error);
    return { ...defaultSettings(), ...((data as Row<Partial<Settings>> | null)?.data ?? {}) };
  }

  async saveSettings(s: Settings) {
    const { error } = await this.db.from("settings").upsert({ id: 1, data: s });
    fail("saveSettings", error);
  }

  async hit(bucket: string, limit: number, windowMs: number, now: Date) {
    const since = new Date(now.getTime() - windowMs).toISOString();
    const { count, error } = await this.db
      .from("rate_hits")
      .select("id", { count: "exact", head: true })
      .eq("bucket", bucket)
      .gte("at", since);
    fail("hit count", error);
    if ((count ?? 0) >= limit) return false;
    const { error: e2 } = await this.db.from("rate_hits").insert({ bucket, at: now.toISOString() });
    fail("hit insert", e2);
    // opportunistic cleanup of this bucket's expired rows
    await this.db.from("rate_hits").delete().eq("bucket", bucket).lt("at", since);
    return true;
  }

  // ---- admin account ----
  async getAdminCredentials(): Promise<AdminCredentials | null> {
    const { data, error } = await this.db.from("admin_credentials").select("data").eq("id", 1).maybeSingle();
    // Only "table missing" means "no record" (env fallback). Any other error must fail closed, otherwise
    // a database blip would re-enable an old env password after a reset.
    if (error && MISSING_TABLE.has((error as { code?: string }).code ?? "")) return null;
    fail("getAdminCredentials", error);
    return (data as Row<AdminCredentials> | null)?.data ?? null;
  }

  private adminWriteFail(op: string, error: { message: string; code?: string } | null): void {
    if (error && MISSING_TABLE.has(error.code ?? "")) throw new AdminStorageMissing();
    fail(op, error);
  }

  async saveAdminCredentials(c: AdminCredentials) {
    const { error } = await this.db.from("admin_credentials").upsert({ id: 1, data: { ...c, rev: revOf(c) } });
    this.adminWriteFail("saveAdminCredentials", error);
  }

  async createAdminCredentials(seed: AdminCredentials) {
    const { data, error } = await this.db
      .from("admin_credentials")
      .upsert({ id: 1, data: { ...seed, rev: revOf(seed) } }, { onConflict: "id", ignoreDuplicates: true })
      .select("id");
    this.adminWriteFail("createAdminCredentials", error);
    return (data?.length ?? 0) === 1;
  }

  async updateAdminCredentials(expectedRev: number, next: AdminCredentials) {
    const { data, error } = await this.db
      .from("admin_credentials")
      .update({ data: { ...next, rev: expectedRev + 1 } })
      .eq("id", 1)
      .eq("data->>rev", String(expectedRev))
      .select("id");
    this.adminWriteFail("updateAdminCredentials", error);
    return (data?.length ?? 0) === 1;
  }

  async consumeResetToken(tokenHash: string, newPasswordHash: string, now: Date) {
    // Compare-and-set on the token hash AND the write counter: of two concurrent submissions exactly
    // one gets a row back, and a concurrent account edit is never reverted (we re-read and retry).
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await this.getAdminCredentials();
      if (!cur || !tokenMatches(cur, tokenHash, now)) return false;
      const { resetTokenHash: _h, resetExpiresAt: _e, ...rest } = cur;
      const { data, error } = await this.db
        .from("admin_credentials")
        .update({ data: { ...rest, passwordHash: newPasswordHash, sv: cur.sv + 1, rev: revOf(cur) + 1 } })
        .eq("id", 1)
        .eq("data->>resetTokenHash", tokenHash)
        .eq("data->>rev", String(revOf(cur)))
        .select("id");
      this.adminWriteFail("consumeResetToken", error);
      if ((data?.length ?? 0) === 1) return true;
    }
    return false;
  }

  // ---- customer accounts ----
  private customerFail(op: string, error: { message: string; code?: string } | null): void {
    if (error && MISSING_TABLE.has(error.code ?? "")) throw new CustomerStorageMissing();
    fail(op, error);
  }

  private toCustomerRow(c: Customer, rev: number) {
    const { id: _i, email: _e, googleSub: _g, ...rest } = c;
    void _i; void _e; void _g;
    return { id: c.id, email: c.email, google_sub: c.googleSub ?? null, data: { ...rest, rev } };
  }

  private fromCustomerRow(r: CustomerRow): Customer {
    return { ...r.data, id: r.id, email: r.email, ...(r.google_sub ? { googleSub: r.google_sub } : {}) } as Customer;
  }

  private async findCustomer(col: "id" | "email" | "google_sub", value: string): Promise<Customer | null> {
    const { data, error } = await this.db.from("customers").select("id,email,google_sub,data").eq(col, value).maybeSingle();
    this.customerFail("getCustomer", error);
    return data ? this.fromCustomerRow(data as CustomerRow) : null;
  }
  getCustomerById(id: string) {
    return this.findCustomer("id", id);
  }
  getCustomerByEmail(email: string) {
    return this.findCustomer("email", email);
  }
  getCustomerByGoogleSub(sub: string) {
    return this.findCustomer("google_sub", sub);
  }

  async createCustomer(c: Customer) {
    const { error } = await this.db.from("customers").insert({ ...this.toCustomerRow(c, revOf(c)), created_at: c.createdAt });
    // 23505 = unique violation: a signup race for the same email is just "already registered".
    if (error && (error as { code?: string }).code === "23505") return false;
    this.customerFail("createCustomer", error);
    return true;
  }

  async listCustomers() {
    const { data, error } = await this.db.from("customers").select("id,email,google_sub,data").order("created_at", { ascending: false });
    this.customerFail("listCustomers", error);
    return ((data ?? []) as CustomerRow[]).map((r) => this.fromCustomerRow(r));
  }

  async updateCustomer(expectedRev: number, next: Customer) {
    const { data, error } = await this.db
      .from("customers")
      .update(this.toCustomerRow(next, expectedRev + 1))
      .eq("id", next.id)
      .eq("data->>rev", String(expectedRev))
      .select("id");
    if (error && (error as { code?: string }).code === "23505") return false;
    this.customerFail("updateCustomer", error);
    return (data?.length ?? 0) === 1;
  }

  async createCustomerToken(t: { hash: string; customerId: string; purpose: CustomerTokenPurpose; expiresAt: Date }) {
    const { error } = await this.db
      .from("customer_tokens")
      .insert({ id: t.hash, customer_id: t.customerId, purpose: t.purpose, expires_at: t.expiresAt.toISOString() });
    this.customerFail("createCustomerToken", error);
  }

  async consumeCustomerToken(hash: string, purpose: CustomerTokenPurpose, now: Date) {
    // One DELETE ... RETURNING: of two concurrent uses exactly one gets the row back.
    const { data, error } = await this.db
      .from("customer_tokens")
      .delete()
      .eq("id", hash)
      .eq("purpose", purpose)
      .gt("expires_at", now.toISOString())
      .select("customer_id");
    this.customerFail("consumeCustomerToken", error);
    const rows = (data ?? []) as Array<{ customer_id: string }>;
    return rows.length === 1 ? rows[0].customer_id : null;
  }

  async customerTokenValid(hash: string, purpose: CustomerTokenPurpose, now: Date) {
    const { data, error } = await this.db
      .from("customer_tokens")
      .select("id")
      .eq("id", hash)
      .eq("purpose", purpose)
      .gt("expires_at", now.toISOString())
      .maybeSingle();
    this.customerFail("customerTokenValid", error);
    return !!data;
  }

  async deleteCustomerTokens(customerId: string, purpose: CustomerTokenPurpose) {
    const { error } = await this.db.from("customer_tokens").delete().eq("customer_id", customerId).eq("purpose", purpose);
    this.customerFail("deleteCustomerTokens", error);
  }

  async listOrdersForCustomer(customerId: string) {
    const { data, error } = await this.db
      .from("orders")
      .select("data")
      .eq("data->>customerId", customerId)
      .order("created_at", { ascending: false });
    fail("listOrdersForCustomer", error);
    return ((data ?? []) as Row<Order>[]).map((r) => r.data);
  }

  async listUnlinkedOrdersByEmail(email: string) {
    // ilike with the wildcards of the address escaped = case-insensitive equality; re-checked exactly below.
    const pattern = email.replace(/[\\%_]/g, (m) => `\\${m}`);
    const { data, error } = await this.db.from("orders").select("data").ilike("data->>email", pattern).is("data->>customerId", null);
    fail("listUnlinkedOrdersByEmail", error);
    return ((data ?? []) as Row<Order>[]).map((r) => r.data).filter((o) => !o.customerId && sameEmail(o.email, email));
  }

  async linkOrder(orderId: string, customerId: string) {
    let result = false;
    // compute runs again on every CAS retry; the value left by the last (successful) run is the truth.
    await this.updateOrder(orderId, (cur) => {
      result = !cur.customerId || cur.customerId === customerId;
      return cur.customerId ? cur : { ...cur, customerId };
    });
    return result;
  }
}

type CustomerRow = { id: string; email: string; google_sub: string | null; data: Omit<Customer, "id" | "email" | "googleSub"> };

/** Postgres "undefined_table" / PostgREST "table not in schema cache": migration 0002 not run yet. */
const MISSING_TABLE = new Set(["42P01", "PGRST205"]);

export function createSupabaseStore(): SupabaseStore {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are required when DATA_STORE=supabase");
  return new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
}
