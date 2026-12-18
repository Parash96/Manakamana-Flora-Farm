import { describe, expect, it } from "vitest";
import {
  dayLabel, groupByNepalDay, historyOrders, isUnseen, parseHistoryRange, rangeStart, recentOrders, unseenCount,
} from "@/app/admin/_lib/orderView";
import type { Order } from "@/data/types";

const o = (id: string, createdAt: string, over: Partial<Order> = {}): Order => ({
  id, name: "N", phone: "p", address: "a", area: "Kathmandu", deliveryDate: "2027-01-01", payment: "Cash on Delivery",
  items: [], subtotal: 0, delivery: "by-distance", status: "new", telegramSent: true, createdAt, lang: "en", ...over,
});
// 2026-12-18 10:00 Nepal time = 04:15 UTC
const NOW = new Date("2026-12-18T04:15:00Z");

describe("isUnseen", () => {
  it("is true only for never-opened orders still in 'new'", () => {
    expect(isUnseen(o("a", "x"))).toBe(true);
    expect(isUnseen(o("a", "x", { seenAt: "2026-12-18T00:00:00Z" }))).toBe(false);
    expect(isUnseen(o("a", "x", { status: "confirmed" }))).toBe(false);
    expect(isUnseen(o("a", "x", { status: "cancelled" }))).toBe(false);
    expect(unseenCount([o("a", "x"), o("b", "x", { seenAt: "t" }), o("c", "x")])).toBe(2);
  });
});

describe("history ranges", () => {
  it("only knows today, 7d and 30d; anything else is 7d (so no URL asks for more than a month)", () => {
    expect(parseHistoryRange("today")).toBe("today");
    expect(parseHistoryRange("30d")).toBe("30d");
    expect(parseHistoryRange("90d")).toBe("7d");
    expect(parseHistoryRange(["30d"])).toBe("7d");
    expect(parseHistoryRange(undefined)).toBe("7d");
  });
  it("today starts at the last Nepal midnight", () => {
    // Nepal midnight 2026-12-18 00:00 = 2026-12-17T18:15:00Z
    expect(rangeStart("today", NOW).toISOString()).toBe("2026-12-17T18:15:00.000Z");
    expect(rangeStart("today", new Date("2026-12-17T18:14:00Z")).toISOString()).toBe("2026-12-16T18:15:00.000Z");
  });
  it("7d and 30d count back from now; 30 days is the ceiling", () => {
    expect(rangeStart("7d", NOW).toISOString()).toBe("2026-12-11T04:15:00.000Z");
    expect(rangeStart("30d", NOW).toISOString()).toBe("2026-11-18T04:15:00.000Z");
  });
  const orders = [
    o("today", "2026-12-18T01:00:00Z"),
    o("yesterday", "2026-12-17T10:00:00Z"),
    o("five", "2026-12-13T10:00:00Z"),
    o("twenty", "2026-11-28T10:00:00Z"),
    o("forty", "2026-11-08T10:00:00Z"),
  ];
  it("filters and sorts newest first", () => {
    expect(historyOrders(orders, "today", NOW).map((x) => x.id)).toEqual(["today"]);
    expect(historyOrders(orders, "7d", NOW).map((x) => x.id)).toEqual(["today", "yesterday", "five"]);
    expect(historyOrders(orders, "30d", NOW).map((x) => x.id)).toEqual(["today", "yesterday", "five", "twenty"]);
    expect(recentOrders(orders, NOW).map((x) => x.id)).toEqual(["today", "yesterday", "five"]);
  });
});

describe("groupByNepalDay", () => {
  it("groups by Nepal calendar day, not UTC", () => {
    // 2026-12-17T19:00Z is already 18 Dec 00:45 in Nepal
    const g = groupByNepalDay([o("c", "2026-12-17T19:00:00Z"), o("b", "2026-12-17T17:00:00Z"), o("a", "2026-12-17T10:00:00Z")]);
    expect(g.map((x) => [x.key, x.orders.map((y) => y.id)])).toEqual([["20261218", ["c"]], ["20261217", ["b", "a"]]]);
    expect(g[0].label).toBe("Fri, 18 Dec 2026");
  });
  it("labels a key", () => expect(dayLabel("20270105")).toBe("Tue, 5 Jan 2027"));
});
