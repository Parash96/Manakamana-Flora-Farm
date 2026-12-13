import { describe, expect, it } from "vitest";
import { makeProduct } from "./fixtures";
import { rankSales, PERIOD_DAYS } from "@/app/admin/_lib/salesRanking";
import type { Order, OrderItem, Product } from "@/data/types";

const NOW = new Date("2026-12-13T12:00:00.000Z");
const DAY = 86_400_000;

function line(productId: string, qty: number, unitPrice = 100, optionKey = "bag-small", name = `Plant ${productId}`): OrderItem {
  return { productId, name, optionKey, optionLabel: optionKey, unitPrice, qty, lineTotal: unitPrice * qty };
}

let n = 0;
function order(items: OrderItem[], opts: { status?: Order["status"]; daysAgo?: number; at?: string } = {}): Order {
  n++;
  return {
    id: `MFF-20261213-${String(n).padStart(3, "0")}`,
    name: "Test",
    phone: "9800000000",
    address: "Somewhere",
    area: "Kathmandu",
    deliveryDate: "2026-12-20",
    payment: "Cash on Delivery",
    items,
    subtotal: items.reduce((s, i) => s + i.lineTotal, 0),
    delivery: "by-distance",
    status: opts.status ?? "new",
    telegramSent: true,
    createdAt: opts.at ?? new Date(NOW.getTime() - (opts.daysAgo ?? 1) * DAY).toISOString(),
    lang: "en",
  };
}

function product(id: string, extra: Partial<Product> = {}): Product {
  return makeProduct({ id, slug: id, name: `Plant ${id}`, createdAt: "2026-01-01T00:00:00.000Z", ...extra });
}

describe("rankSales", () => {
  it("ranks best sellers by units, grouping every option of a product and summing revenue", () => {
    const products = ["a", "b", "c", "d"].map((id) => product(id));
    const orders = [
      order([line("a", 2, 100, "bag-small"), line("a", 1, 300, "pot-big")]),
      order([line("b", 5, 50)]),
      order([line("c", 1, 1000)]),
    ];
    const { best } = rankSales(orders, products, { now: NOW, period: "all" });
    expect(best.map((r) => [r.productId, r.units, r.revenue])).toEqual([
      ["b", 5, 250],
      ["a", 3, 500],
      ["c", 1, 1000],
    ]);
  });

  it("leaves out cancelled orders", () => {
    const products = [product("a"), product("b")];
    const orders = [order([line("a", 9)], { status: "cancelled" }), order([line("b", 1)], { status: "delivered" })];
    const { best } = rankSales(orders, products, { now: NOW, period: "all" });
    expect(best.map((r) => r.productId)).toEqual(["b"]);
  });

  it("counts only the last 30 days by default period, boundary included", () => {
    expect(PERIOD_DAYS).toBe(30);
    const products = [product("a"), product("b"), product("c")];
    const edge = new Date(NOW.getTime() - 30 * DAY).toISOString();
    const justOut = new Date(NOW.getTime() - 30 * DAY - 1).toISOString();
    const orders = [order([line("a", 1)], { at: edge }), order([line("b", 4)], { at: justOut }), order([line("c", 2)], { daysAgo: 3 })];
    expect(rankSales(orders, products, { now: NOW, period: "30d" }).best.map((r) => r.productId)).toEqual(["c", "a"]);
    expect(rankSales(orders, products, { now: NOW, period: "all" }).best.map((r) => r.productId)).toEqual(["b", "c", "a"]);
  });

  it("lists in-stock products with no sales as lowest sellers at 0 sold", () => {
    const products = [product("a"), product("b"), product("c"), product("d")];
    const { best, lowest } = rankSales([], products, { now: NOW, period: "30d" });
    expect(best).toEqual([]);
    expect(lowest.map((r) => [r.productId, r.units, r.revenue])).toEqual([
      ["a", 0, 0],
      ["b", 0, 0],
      ["c", 0, 0],
    ]);
  });

  it("never shows a product in both lists", () => {
    const products = [product("a"), product("b"), product("c"), product("d")];
    const orders = [order([line("a", 3), line("b", 2), line("c", 1)])];
    const { best, lowest } = rankSales(orders, products, { now: NOW, period: "all" });
    expect(best.map((r) => r.productId)).toEqual(["a", "b", "c"]);
    expect(lowest.map((r) => r.productId)).toEqual(["d"]);
  });

  it("keeps lowest sellers apart from best sellers when many products sold", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"];
    const products = ids.map((id) => product(id));
    const orders = [order(ids.map((id, i) => line(id, 10 - i)))];
    const { best, lowest } = rankSales(orders, products, { now: NOW, period: "all" });
    expect(best.map((r) => r.productId)).toEqual(["a", "b", "c"]);
    expect(lowest.map((r) => [r.productId, r.units])).toEqual([
      ["g", 4],
      ["f", 5],
      ["e", 6],
    ]);
  });

  it("breaks ties by older createdAt, then name, so the order is stable", () => {
    const products = [
      product("z", { name: "Zinnia", createdAt: "2026-03-01T00:00:00.000Z" }),
      product("y", { name: "Aloe", createdAt: "2026-03-01T00:00:00.000Z" }),
      product("x", { name: "Marigold", createdAt: "2026-01-01T00:00:00.000Z" }),
      product("w", { name: "Basil", createdAt: "2026-02-01T00:00:00.000Z" }),
    ];
    const { lowest } = rankSales([], products, { now: NOW, period: "all" });
    expect(lowest.map((r) => r.name)).toEqual(["Marigold", "Basil", "Aloe"]);
    // Equal units among best sellers: higher revenue first, then name.
    const orders = [order([line("z", 2, 100), line("y", 2, 100), line("x", 2, 500)])];
    expect(rankSales(orders, products, { now: NOW, period: "all" }).best.map((r) => r.name)).toEqual(["Marigold", "Aloe", "Zinnia"]);
  });

  it("excludes fully out-of-stock products from lowest sellers", () => {
    const products = [
      product("a", { inStock: false }),
      product("b", { options: product("b").options.map((o) => ({ ...o, inStock: false })) }),
      product("c"),
    ];
    const { lowest } = rankSales([], products, { now: NOW, period: "all" });
    expect(lowest.map((r) => r.productId)).toEqual(["c"]);
  });

  it("shows a deleted product in best sellers by the name on the order, never in lowest", () => {
    const products = [product("a")];
    const orders = [order([line("gone", 4, 200, "bag-small", "Old Fern")]), order([line("a", 1)])];
    const { best, lowest } = rankSales(orders, products, { now: NOW, period: "all" });
    expect(best[0]).toMatchObject({ productId: "gone", name: "Old Fern", units: 4, revenue: 800, exists: false });
    expect(best[0].image).toBeUndefined();
    expect(lowest.map((r) => r.productId)).toEqual([]);
  });

  it("uses the product's current name and first image when it still exists", () => {
    const products = [product("a", { name: "Monstera", images: [{ url: "/img/products/monstera-960.webp", alt: "Monstera" }] })];
    const orders = [order([line("a", 1, 100, "bag-small", "Old name")])];
    const { best } = rankSales(orders, products, { now: NOW, period: "all" });
    expect(best[0]).toMatchObject({ name: "Monstera", image: "/img/products/monstera-960.webp", exists: true });
  });
});
