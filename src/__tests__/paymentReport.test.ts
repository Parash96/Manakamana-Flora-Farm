import { describe, expect, it } from "vitest";
import { canShowReportBox, nextReport, normalizeEsewaCode } from "@/lib/paymentReport";
import type { Order } from "@/data/types";

const now = new Date("2026-12-23T00:00:00Z");
const order = (o: Partial<Order> = {}) => ({ payment: "eSewa", status: "new", ...o }) as Order;

describe("normalizeEsewaCode", () => {
  it("strips whitespace and uppercases", () => expect(normalizeEsewaCode(" 0abc 123 ")).toBe("0ABC123"));
  it("rejects bad input", () => {
    for (const bad of ["abc", "0ABC-123", "", "A".repeat(31), 12345678, null, undefined]) expect(normalizeEsewaCode(bad)).toBeNull();
  });
});

describe("nextReport", () => {
  it("first, same, new, limit", () => {
    const a = nextReport(undefined, "AAAAAA", now) as { report: { count: number }; alert: boolean };
    expect(a).toMatchObject({ alert: true, report: { code: "AAAAAA", count: 1 } });
    expect(nextReport(a.report as never, "AAAAAA", now)).toMatchObject({ alert: false });
    const b = nextReport(a.report as never, "BBBBBB", now) as { report: { count: number } };
    expect(b.report.count).toBe(2);
    const c = nextReport(b.report as never, "CCCCCC", now) as { report: { count: number } };
    expect(c.report.count).toBe(3);
    expect(nextReport(c.report as never, "DDDDDD", now)).toEqual({ error: "limit" });
  });
});

describe("canShowReportBox", () => {
  it("only for manual eSewa that is open and unpaid", () => {
    expect(canShowReportBox(order())).toBe(true);
    expect(canShowReportBox(order({ payment: "Cash on Delivery" }))).toBe(false);
    expect(canShowReportBox(order({ manualPayment: { paidAt: "x", by: "owner" } }))).toBe(false);
    expect(canShowReportBox(order({ status: "cancelled" }))).toBe(false);
    expect(canShowReportBox(order({ paymentStatus: "pending" }))).toBe(false);
  });
});
