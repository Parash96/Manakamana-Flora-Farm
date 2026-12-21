import { describe, expect, it } from "vitest";
import { statsFor } from "@/app/admin/_lib/salesStats";
import type { Order } from "@/data/types";

let n = 0;
function order(at: string, opts: Partial<Order> = {}): Order {
  n++;
  return {
    id: `O-${n}`, name: "T", phone: "9800000000", address: "x", area: "Pokhara", deliveryDate: "2026-12-20",
    payment: "Cash on Delivery", items: [], subtotal: 1000, delivery: "by-distance", status: "new",
    telegramSent: true, createdAt: at, lang: "en", ...opts,
  };
}
const paid = { manualPayment: { paidAt: "2026-12-21T00:00:00.000Z", by: "owner" as const } };

// Mon 21 Dec 2026 06:00 UTC = 11:45 NPT
const NOW = new Date("2026-12-21T06:00:00.000Z");

describe("statsFor", () => {
  it("counts paid revenue, unpaid total, and excludes cancelled orders", () => {
    const orders = [
      order("2026-12-21T01:00:00.000Z", paid),
      order("2026-12-21T02:00:00.000Z", { deliveryQuote: { fee: 200, vehicle: "bike", reason: "Bike", distanceKm: 3, lat: 1, lng: 1, routed: true } }),
      order("2026-12-21T03:00:00.000Z", { ...paid, status: "cancelled" }),
      order("2026-12-21T03:00:00.000Z", { status: "cancelled" }),
      order("2026-12-21T04:00:00.000Z", { payment: "eSewa", paymentStatus: "paid" }),
    ];
    const s = statsFor(orders, "day", NOW);
    expect(s.count).toBe(3);
    expect(s.revenuePaid).toBe(2000);
    expect(s.unpaidTotal).toBe(1200); // subtotal + delivery fee
  });

  it("day boundary is Nepal midnight (18:15 UTC)", () => {
    const orders = [order("2026-12-20T18:14:00.000Z", paid), order("2026-12-20T18:15:00.000Z", paid)];
    const s = statsFor(orders, "day", NOW);
    expect(s.count).toBe(1); // 18:14 UTC is still the 20th in Nepal
    const last = s.buckets[s.buckets.length - 1];
    const prev = s.buckets[s.buckets.length - 2];
    expect(last.count).toBe(1);
    expect(prev.count).toBe(1);
  });

  it("23:30 UTC counts as the next Nepal day", () => {
    const now = new Date("2026-12-22T00:30:00.000Z"); // 06:15 NPT on the 22nd
    const s = statsFor([order("2026-12-21T23:30:00.000Z", paid)], "day", now);
    expect(s.count).toBe(1);
  });

  it("day: 7 daily buckets, oldest first, current is last and flagged", () => {
    const s = statsFor([order("2026-12-15T10:00:00.000Z", paid)], "day", NOW);
    expect(s.buckets).toHaveLength(7);
    expect(s.buckets[6].current).toBe(true);
    expect(s.buckets.filter((b) => b.current)).toHaveLength(1);
    expect(s.buckets[6].label).toBe("Mon 21 Dec");
    expect(s.buckets[0].label).toBe("Tue 15 Dec");
    expect(s.buckets[0].count).toBe(1);
  });

  it("week starts on Sunday in Nepal time", () => {
    // Sun 20 Dec 2026 00:00 NPT = Sat 19 Dec 18:15 UTC
    const orders = [order("2026-12-19T18:14:00.000Z", paid), order("2026-12-19T18:15:00.000Z", paid), order("2026-12-21T01:00:00.000Z", paid)];
    const s = statsFor(orders, "week", NOW);
    expect(s.count).toBe(2);
    expect(s.buckets).toHaveLength(8);
    expect(s.buckets[7].count).toBe(2);
    expect(s.buckets[6].count).toBe(1);
    expect(s.buckets[7].label).toBe("Week of 20 Dec");
  });

  it("month: 12 buckets across a year boundary, Gregorian", () => {
    const now = new Date("2027-01-02T06:00:00.000Z");
    const orders = [order("2026-12-31T18:14:00.000Z", paid), order("2026-12-31T18:15:00.000Z", paid), order("2026-01-15T00:00:00.000Z", paid)];
    const s = statsFor(orders, "month", now);
    expect(s.buckets).toHaveLength(12);
    expect(s.buckets[11].label).toBe("Jan 2027");
    expect(s.buckets[10].label).toBe("Dec 2026");
    expect(s.buckets[11].count).toBe(1); // 18:15 UTC on 31 Dec is 1 Jan in Nepal
    expect(s.buckets[10].count).toBe(1);
    expect(s.buckets[0].label).toBe("Feb 2026");
    expect(s.count).toBe(1);
  });

  it("year: 5 buckets, current year totals", () => {
    const orders = [order("2026-12-31T18:15:00.000Z", paid), order("2026-06-01T00:00:00.000Z", paid), order("2022-03-01T00:00:00.000Z", paid), order("2021-03-01T00:00:00.000Z", paid)];
    const s = statsFor(orders, "year", new Date("2026-12-21T06:00:00.000Z"));
    expect(s.buckets.map((b) => b.label)).toEqual(["2022", "2023", "2024", "2025", "2026"]);
    expect(s.count).toBe(1);
    expect(s.buckets[0].count).toBe(1);
    expect(s.revenuePaid).toBe(1000);
    // the 31 Dec 18:15 UTC order is 2027 in Nepal, after "now": not counted
  });

  it("bucket revenue is paid only; counts include unpaid", () => {
    const s = statsFor([order("2026-12-21T01:00:00.000Z", paid), order("2026-12-21T02:00:00.000Z")], "day", NOW);
    expect(s.buckets[6]).toMatchObject({ count: 2, revenue: 1000 });
  });
});
