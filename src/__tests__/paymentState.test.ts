import { describe, expect, it } from "vitest";
import { derivePayment, isOpenOrder, isPaymentPending } from "@/lib/paymentState";
import { paymentLabel } from "@/app/admin/_lib/paymentView";
import { filterByPayment, parsePayFilter, pendingPaymentCount } from "@/app/admin/_lib/orderView";
import { applyManualPayment } from "@/data/helpers";
import type { Order } from "@/data/types";

const o = (over: Partial<Order> = {}): Order => ({
  id: "A", name: "N", phone: "p", address: "a", area: "Pokhara", deliveryDate: "2027-01-01", payment: "Cash on Delivery",
  items: [], subtotal: 0, delivery: "by-distance", status: "new", telegramSent: true, createdAt: "2026-12-13T05:00:00.000Z", lang: "en", ...over,
});
const esewa = (over: Partial<Order> = {}) => o({ payment: "eSewa", paymentStatus: "pending", esewa: { env: "test", uuids: ["u"], attempts: 1 }, ...over });
const khalti = (over: Partial<Order> = {}) => o({ payment: "Khalti", paymentStatus: "pending", khalti: { env: "live", pidxs: ["p"], attempts: 1 }, ...over });
const PAID_AT = "2026-12-13T06:30:00.000Z"; // 12:15 Nepal

describe("derivePayment", () => {
  it("offline orders without a mark are pending: cash, bank transfer, legacy Khalti (also old orders with no fields)", () => {
    for (const payment of ["Cash on Delivery", "Bank Transfer", "Khalti"] as const) {
      const s = derivePayment(o({ payment }));
      expect(s).toMatchObject({ state: "pending", source: null, online: false });
    }
    expect(paymentLabel(derivePayment(o()))).toBe("Pending · Cash on delivery");
    expect(paymentLabel(derivePayment(o({ payment: "Bank Transfer" })))).toBe("Pending · Bank transfer");
    expect(paymentLabel(derivePayment(o({ payment: "Khalti" })))).toBe("Pending · Khalti (arranged)");
  });
  it("gateway payments: awaiting, failed, paid with ref, time and TEST", () => {
    expect(derivePayment(esewa()).state).toBe("awaiting");
    expect(derivePayment(esewa({ paymentStatus: "failed" })).state).toBe("failed");
    expect(derivePayment(khalti()).state).toBe("awaiting");
    // manual eSewa: no gateway data, no status -> offline, markable
    const manual = derivePayment(esewa({ paymentStatus: undefined, esewa: undefined }));
    expect(manual).toMatchObject({ state: "pending", online: false });
    expect(paymentLabel(manual)).toBe("Pending · eSewa (manual)");
    const paid = derivePayment(esewa({ paymentStatus: "paid", esewa: { env: "test", uuids: ["u"], attempts: 1, refId: "R1", paidAt: PAID_AT } }));
    expect(paid).toMatchObject({ state: "paid", source: "gateway", ref: "R1", test: true, paidAt: PAID_AT });
    expect(paymentLabel(paid)).toBe("Paid · eSewa (TEST) · 13 Dec, 12:15 · ref R1");
    const k = derivePayment(khalti({ paymentStatus: "paid", khalti: { env: "live", pidxs: ["p"], attempts: 1, transactionId: "T9", paidAt: PAID_AT, refunded: true } }));
    expect(k).toMatchObject({ state: "paid", source: "gateway", ref: "T9", refunded: true });
    expect(k.test).toBeUndefined();
    expect(paymentLabel(k)).toBe("Paid · Khalti · 13 Dec, 12:15 · txn T9");
  });
  it("the owner's mark makes any unpaid order Paid · by owner, with method and time", () => {
    const cod = derivePayment(o({ manualPayment: { paidAt: PAID_AT, by: "owner" } }));
    expect(cod).toMatchObject({ state: "paid", source: "owner" });
    expect(paymentLabel(cod)).toBe("Paid · by owner · Cash on delivery · 13 Dec, 12:15");
    expect(derivePayment(esewa({ paymentStatus: "failed", manualPayment: { paidAt: PAID_AT, by: "owner" } })).source).toBe("owner");
  });
  it("a gateway payment beats a leftover owner mark", () => {
    const s = derivePayment(esewa({ paymentStatus: "paid", manualPayment: { paidAt: PAID_AT, by: "owner" } }));
    expect(s.source).toBe("gateway");
  });
  it("cancelled and unpaid is 'Cancelled · not paid', never pending; cancelled but paid stays paid", () => {
    const c = derivePayment(o({ status: "cancelled" }));
    expect(c.state).toBe("cancelled");
    expect(isPaymentPending(c)).toBe(false);
    expect(paymentLabel(c)).toBe("Cancelled · not paid");
    expect(derivePayment(esewa({ status: "cancelled" })).state).toBe("cancelled");
    expect(derivePayment(esewa({ status: "cancelled", paymentStatus: "paid" })).state).toBe("paid");
  });
  it("open orders are new or confirmed", () => {
    expect(["new", "confirmed", "delivered", "cancelled"].map((status) => isOpenOrder({ status: status as Order["status"] }))).toEqual([true, true, false, false]);
  });
});

describe("payment filter and dashboard count", () => {
  const list = [
    o({ id: "cod" }),
    o({ id: "bank", payment: "Bank Transfer", manualPayment: { paidAt: PAID_AT, by: "owner" } }),
    esewa({ id: "ok", paymentStatus: "paid" }),
    esewa({ id: "wait" }),
    esewa({ id: "fail", paymentStatus: "failed" }),
    o({ id: "gone", status: "cancelled" }),
    o({ id: "done", status: "delivered" }),
  ];
  it("parses the URL value; unknown means all", () => {
    expect(parsePayFilter("paid")).toBe("paid");
    expect(parsePayFilter("pending")).toBe("pending");
    expect(parsePayFilter("x")).toBe("all");
    expect(parsePayFilter(["paid"])).toBe("all");
    expect(parsePayFilter(undefined)).toBe("all");
  });
  it("paid / pending (failed and awaiting count as pending, cancelled never)", () => {
    const ids = (f: "all" | "paid" | "pending") => filterByPayment(list, f).map((x) => x.id);
    expect(ids("all")).toHaveLength(7);
    expect(ids("paid")).toEqual(["bank", "ok"]);
    expect(ids("pending")).toEqual(["cod", "wait", "fail", "done"]);
  });
  it("the dashboard counts pending among open orders only (delivered and cancelled excluded)", () => {
    expect(pendingPaymentCount(list)).toBe(3);
  });
});

describe("applyManualPayment", () => {
  const at = new Date(PAID_AT);
  it("marks, keeps the first time, and undoes", () => {
    const m = applyManualPayment(o(), true, at);
    expect(m.manualPayment).toEqual({ paidAt: PAID_AT, by: "owner" });
    expect(applyManualPayment(m, true, new Date("2027-01-01"))).toBe(m);
    const u = applyManualPayment(m, false, at);
    expect(u).not.toHaveProperty("manualPayment");
    expect(applyManualPayment(u, false, at)).toBe(u);
  });
  it("never touches a gateway-confirmed payment, in either direction", () => {
    const g = esewa({ paymentStatus: "paid", esewa: { env: "live", uuids: ["u"], attempts: 1, refId: "R", paidAt: PAID_AT } });
    expect(applyManualPayment(g, true, at)).toBe(g);
    expect(applyManualPayment(g, false, at)).toBe(g);
    const withMark = { ...g, manualPayment: { paidAt: PAID_AT, by: "owner" as const } };
    expect(applyManualPayment(withMark, false, at)).toBe(withMark);
  });
  it("marking an awaiting eSewa order leaves every gateway field alone", () => {
    const w = esewa({ paymentStatus: "failed" });
    const m = applyManualPayment(w, true, at);
    expect(m).toMatchObject({ paymentStatus: "failed", esewa: w.esewa, manualPayment: { by: "owner" } });
  });
  it("a cancelled order cannot be marked, but a mark on it can be undone", () => {
    expect(applyManualPayment(o({ status: "cancelled" }), true, at).manualPayment).toBeUndefined();
    expect(applyManualPayment(o({ status: "cancelled", manualPayment: { paidAt: PAID_AT, by: "owner" } }), false, at).manualPayment).toBeUndefined();
  });
});
