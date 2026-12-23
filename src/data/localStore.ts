import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DataStore } from "./store";
import { applyPaymentReport } from "@/lib/paymentReport";
import { revOf, applyManualPayment, applyPayment, applyStock, applyOptionPrices, applyStockDelta, defaultSettings, matchesFilter, sameEmail, sortProducts, tokenMatches } from "./helpers";
import { nepalDateKey, orderIdFor } from "@/lib/orderId";
import type { AdminCredentials, Customer, CustomerTokenPurpose, Lead, Order, OrderRange, Product, Settings } from "./types";

export class LocalStore implements DataStore {
  private dir: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(opts: { dir?: string } = {}) {
    this.dir = opts.dir ?? process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
  }

  /** Serialise every operation (reads and writes) through one in-process queue. */
  private run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async read<T>(name: string, fallback: T): Promise<T> {
    try {
      return JSON.parse(await fs.readFile(path.join(this.dir, name), "utf8")) as T;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
      throw e;
    }
  }

  private async write(name: string, data: unknown): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const file = path.join(this.dir, name);
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
    await fs.rename(tmp, file);
  }

  listProducts(filter?: Parameters<DataStore["listProducts"]>[0]) {
    return this.run(async () =>
      sortProducts((await this.read<Product[]>("products.json", [])).filter((p) => matchesFilter(p, filter))),
    );
  }

  getProduct(slug: string) {
    return this.run(async () => (await this.read<Product[]>("products.json", [])).find((p) => p.slug === slug) ?? null);
  }

  getProductById(id: string) {
    return this.run(async () => (await this.read<Product[]>("products.json", [])).find((p) => p.id === id) ?? null);
  }

  upsertProduct(p: Product) {
    return this.run(async () => {
      const list = await this.read<Product[]>("products.json", []);
      const i = list.findIndex((x) => x.id === p.id);
      if (i >= 0) list[i] = p;
      else list.push(p);
      await this.write("products.json", list);
      return p;
    });
  }

  deleteProduct(id: string) {
    return this.run(async () => {
      const list = await this.read<Product[]>("products.json", []);
      await this.write("products.json", list.filter((p) => p.id !== id));
    });
  }

  setStock(id: string, optionKey: string | null, inStock: boolean) {
    return this.run(async () => {
      const list = await this.read<Product[]>("products.json", []);
      const i = list.findIndex((p) => p.id === id);
      if (i < 0) return null;
      list[i] = applyStock(list[i], optionKey, inStock);
      await this.write("products.json", list);
      return list[i];
    });
  }

  createOrder(o: Omit<Order, "id" | "createdAt">, now: Date) {
    return this.run(async () => {
      const day = nepalDateKey(now);
      const seq = await this.read<Record<string, number>>("order_seq.json", {});
      seq[day] = (seq[day] ?? 0) + 1;
      const order: Order = { ...o, id: orderIdFor(now, seq[day]), createdAt: now.toISOString() };
      const orders = await this.read<Order[]>("orders.json", []);
      orders.push(order);
      // Sequence first: a crash between writes leaves a gap, never a reused id.
      await this.write("order_seq.json", seq);
      await this.write("orders.json", orders);
      return order;
    });
  }

  listOrders(range?: OrderRange) {
    const from = range?.from?.toISOString();
    const to = range?.to?.toISOString();
    return this.run(async () =>
      (await this.read<Order[]>("orders.json", []))
        .filter((o) => (!from || o.createdAt >= from) && (!to || o.createdAt < to))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)),
    );
  }

  getOrder(id: string) {
    return this.run(async () => (await this.read<Order[]>("orders.json", [])).find((o) => o.id === id) ?? null);
  }

  setPayment(id: string, patch: Parameters<DataStore["setPayment"]>[1]) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const i = orders.findIndex((x) => x.id === id);
      if (i < 0) return false;
      const was = orders[i].paymentStatus === "paid";
      orders[i] = applyPayment(orders[i], patch);
      await this.write("orders.json", orders);
      return !was && orders[i].paymentStatus === "paid";
    });
  }

  setOrderStatus(id: string, status: Order["status"]) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const o = orders.find((x) => x.id === id);
      if (!o) return;
      o.status = status;
      await this.write("orders.json", orders);
    });
  }

  adjustStock(id: string, delta: number) {
    return this.run(async () => {
      const list = await this.read<Product[]>("products.json", []);
      const i = list.findIndex((p) => p.id === id);
      if (i < 0) return null;
      const next = applyStockDelta(list[i], delta);
      const applied = (next.stockQty ?? 0) - (list[i].stockQty ?? 0);
      if (next !== list[i]) {
        list[i] = next;
        await this.write("products.json", list);
      }
      return { product: next, applied };
    });
  }

  setOptionPrices(changes: { id: string; prices: Record<string, number> }[]) {
    return this.run(async () => {
      if (changes.length === 0) return;
      const list = await this.read<Product[]>("products.json", []);
      const byId = new Map(changes.map((c) => [c.id, c.prices]));
      await this.write("products.json", list.map((p) => (byId.has(p.id) ? applyOptionPrices(p, byId.get(p.id)!) : p)));
    });
  }

  setStockTaken(id: string, taken: { productId: string; qty: number }[]) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const o = orders.find((x) => x.id === id);
      if (!o || o.stockTaken) return;
      o.stockTaken = taken;
      await this.write("orders.json", orders);
    });
  }

  markOrderSeen(id: string, at: Date) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const o = orders.find((x) => x.id === id);
      if (!o || o.seenAt) return;
      o.seenAt = at.toISOString();
      await this.write("orders.json", orders);
    });
  }

  setManualPayment(id: string, paid: boolean, at: Date) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const i = orders.findIndex((x) => x.id === id);
      if (i < 0) return null;
      const next = applyManualPayment(orders[i], paid, at);
      if (next !== orders[i]) {
        orders[i] = next;
        await this.write("orders.json", orders);
      }
      return next;
    });
  }

  applyPaymentReport(id: string, code: string, now: Date) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const i = orders.findIndex((x) => x.id === id);
      if (i < 0) return { error: "not-found" } as const;
      const { next, result } = applyPaymentReport(orders[i], code, now);
      if (next !== orders[i]) {
        orders[i] = next;
        await this.write("orders.json", orders);
      }
      return result;
    });
  }

  claimStockReturn(id: string) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const o = orders.find((x) => x.id === id);
      if (!o || o.stockReturned) return false;
      o.stockReturned = true;
      await this.write("orders.json", orders);
      return true;
    });
  }

  markTelegram(kind: "order" | "lead", id: string, sent: boolean) {
    return this.run(async () => {
      const file = kind === "order" ? "orders.json" : "leads.json";
      const list = await this.read<Array<Order | Lead>>(file, []);
      const x = list.find((r) => r.id === id);
      if (!x) return;
      x.telegramSent = sent;
      await this.write(file, list);
    });
  }

  createLead(l: Omit<Lead, "id" | "createdAt">, now: Date = new Date()) {
    return this.run(async () => {
      const lead: Lead = { ...l, id: `L-${randomUUID()}`, createdAt: now.toISOString() };
      const leads = await this.read<Lead[]>("leads.json", []);
      leads.push(lead);
      await this.write("leads.json", leads);
      return lead;
    });
  }

  listLeads() {
    return this.run(async () =>
      (await this.read<Lead[]>("leads.json", [])).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }

  setLeadStatus(id: string, status: Lead["status"]) {
    return this.run(async () => {
      const leads = await this.read<Lead[]>("leads.json", []);
      const l = leads.find((x) => x.id === id);
      if (!l) return;
      l.status = status;
      await this.write("leads.json", leads);
    });
  }

  getSettings() {
    return this.run(async () => ({ ...defaultSettings(), ...(await this.read<Partial<Settings>>("settings.json", {})) }));
  }

  saveSettings(s: Settings) {
    return this.run(() => this.write("settings.json", s));
  }

  hit(bucket: string, limit: number, windowMs: number, now: Date) {
    return this.run(async () => {
      const all = await this.read<Record<string, number[]>>("rate_hits.json", {});
      const t = now.getTime();
      const recent = (all[bucket] ?? []).filter((x) => x > t - windowMs);
      const allowed = recent.length < limit;
      if (allowed) recent.push(t);
      all[bucket] = recent;
      await this.write("rate_hits.json", all);
      return allowed;
    });
  }

  // ---- admin account ----
  getAdminCredentials() {
    return this.run(() => this.read<AdminCredentials | null>("admin.json", null));
  }

  saveAdminCredentials(c: AdminCredentials) {
    return this.run(() => this.write("admin.json", { ...c, rev: revOf(c) }));
  }

  createAdminCredentials(seed: AdminCredentials) {
    return this.run(async () => {
      if (await this.read<AdminCredentials | null>("admin.json", null)) return false;
      await this.write("admin.json", { ...seed, rev: revOf(seed) });
      return true;
    });
  }

  updateAdminCredentials(expectedRev: number, next: AdminCredentials) {
    return this.run(async () => {
      const cur = await this.read<AdminCredentials | null>("admin.json", null);
      if (!cur || revOf(cur) !== expectedRev) return false;
      await this.write("admin.json", { ...next, rev: expectedRev + 1 });
      return true;
    });
  }

  consumeResetToken(tokenHash: string, newPasswordHash: string, now: Date) {
    return this.run(async () => {
      const cur = await this.read<AdminCredentials | null>("admin.json", null);
      if (!cur || !tokenMatches(cur, tokenHash, now)) return false;
      const { resetTokenHash: _h, resetExpiresAt: _e, ...rest } = cur;
      await this.write("admin.json", { ...rest, passwordHash: newPasswordHash, sv: cur.sv + 1, rev: revOf(cur) + 1 });
      return true;
    });
  }

  // ---- customer accounts ----
  createCustomer(c: Customer) {
    return this.run(async () => {
      const all = await this.read<Customer[]>("customers.json", []);
      if (all.some((x) => x.email === c.email || (c.googleSub && x.googleSub === c.googleSub))) return false;
      all.push({ ...c, rev: revOf(c) });
      await this.write("customers.json", all);
      return true;
    });
  }

  getCustomerById(id: string) {
    return this.run(async () => (await this.read<Customer[]>("customers.json", [])).find((c) => c.id === id) ?? null);
  }

  getCustomerByEmail(email: string) {
    return this.run(async () => (await this.read<Customer[]>("customers.json", [])).find((c) => c.email === email) ?? null);
  }

  getCustomerByGoogleSub(sub: string) {
    return this.run(async () => (await this.read<Customer[]>("customers.json", [])).find((c) => c.googleSub === sub) ?? null);
  }

  listCustomers() {
    return this.run(async () => (await this.read<Customer[]>("customers.json", [])).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  updateCustomer(expectedRev: number, next: Customer) {
    return this.run(async () => {
      const all = await this.read<Customer[]>("customers.json", []);
      const i = all.findIndex((c) => c.id === next.id);
      if (i < 0 || revOf(all[i]) !== expectedRev) return false;
      if (next.googleSub && all.some((c, j) => j !== i && c.googleSub === next.googleSub)) return false;
      all[i] = { ...next, rev: expectedRev + 1 };
      await this.write("customers.json", all);
      return true;
    });
  }

  createCustomerToken(t: { hash: string; customerId: string; purpose: CustomerTokenPurpose; expiresAt: Date }) {
    return this.run(async () => {
      const all = await this.read<Array<{ hash: string; customerId: string; purpose: string; expiresAt: string }>>("customer_tokens.json", []);
      all.push({ hash: t.hash, customerId: t.customerId, purpose: t.purpose, expiresAt: t.expiresAt.toISOString() });
      await this.write("customer_tokens.json", all);
    });
  }

  consumeCustomerToken(hash: string, purpose: CustomerTokenPurpose, now: Date) {
    return this.run(async () => {
      const all = await this.read<Array<{ hash: string; customerId: string; purpose: string; expiresAt: string }>>("customer_tokens.json", []);
      const i = all.findIndex((x) => x.hash === hash && x.purpose === purpose && new Date(x.expiresAt).getTime() > now.getTime());
      if (i < 0) return null;
      const [gone] = all.splice(i, 1);
      await this.write("customer_tokens.json", all);
      return gone.customerId;
    });
  }

  customerTokenValid(hash: string, purpose: CustomerTokenPurpose, now: Date) {
    return this.run(async () =>
      (await this.read<Array<{ hash: string; purpose: string; expiresAt: string }>>("customer_tokens.json", [])).some(
        (x) => x.hash === hash && x.purpose === purpose && new Date(x.expiresAt).getTime() > now.getTime(),
      ),
    );
  }

  deleteCustomerTokens(customerId: string, purpose: CustomerTokenPurpose) {
    return this.run(async () => {
      const all = await this.read<Array<{ customerId: string; purpose: string }>>("customer_tokens.json", []);
      const rest = all.filter((x) => !(x.customerId === customerId && x.purpose === purpose));
      if (rest.length !== all.length) await this.write("customer_tokens.json", rest);
    });
  }

  listOrdersForCustomer(customerId: string) {
    return this.run(async () =>
      (await this.read<Order[]>("orders.json", []))
        .filter((o) => o.customerId === customerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)),
    );
  }

  listUnlinkedOrdersByEmail(email: string) {
    return this.run(async () => (await this.read<Order[]>("orders.json", [])).filter((o) => !o.customerId && sameEmail(o.email, email)));
  }

  linkOrder(orderId: string, customerId: string) {
    return this.run(async () => {
      const orders = await this.read<Order[]>("orders.json", []);
      const o = orders.find((x) => x.id === orderId);
      if (!o) return false;
      if (o.customerId) return o.customerId === customerId;
      o.customerId = customerId;
      await this.write("orders.json", orders);
      return true;
    });
  }
}
