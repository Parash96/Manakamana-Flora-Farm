import { describe, expect, it } from "vitest";
import { recommendFor } from "@/lib/recommend";
import type { Order, Product } from "@/data/types";
import { makeProduct } from "./fixtures";

const P = (id: string, over: Partial<Product> = {}) => makeProduct({ id, slug: id, name: id, ...over });
const O = (id: string, createdAt: string, items: [string, number][], over: Partial<Order> = {}): Order =>
  ({ id, createdAt, status: "delivered", items: items.map(([productId, qty]) => ({ productId, qty })), ...over }) as unknown as Order;
const ids = (ps: Product[]) => ps.map((p) => p.id);

describe("recommendFor", () => {
  it("empty history gives nothing", () => {
    expect(recommendFor([], [P("a")])).toEqual({ pickedForYou: [], buyAgain: [] });
  });
  it("ignores cancelled orders and failed eSewa payments", () => {
    const ps = [P("a"), P("b")];
    const r = recommendFor([O("1", "2026-01-01", [["a", 1]], { status: "cancelled" }), O("2", "2026-01-02", [["a", 1]], { paymentStatus: "failed" })], ps);
    expect(r).toEqual({ pickedForYou: [], buyAgain: [] });
  });
  it("pending payments still count", () => {
    expect(ids(recommendFor([O("1", "2026-01-01", [["a", 1]], { paymentStatus: "pending" })], [P("a")]).buyAgain)).toEqual(["a"]);
  });
  it("picks unbought plants from the most-bought category first, by quantity not orders", () => {
    const ps = [P("a", { category: "indoor" }), P("b", { category: "indoor" }), P("c", { category: "fruit" }), P("d", { category: "fruit" }), P("e", { category: "indoor" }), P("f", { category: "fruit" })];
    // indoor: 1 (a), fruit: 3 (c)
    const r = recommendFor([O("1", "2026-01-01", [["a", 1]]), O("2", "2026-01-02", [["c", 3]])], ps);
    expect(ids(r.pickedForYou)).toEqual(["d", "f", "b", "e"]);
  });
  it("excludes bought products, supplies and unbuyable ones", () => {
    const ps = [
      P("a", { category: "indoor" }),
      P("sup", { category: "supplies" }),
      P("off", { category: "indoor", inStock: false }),
      P("zero", { category: "indoor", stockQty: 0 }),
      P("nosize", { category: "indoor", options: makeProduct().options.map((o) => ({ ...o, inStock: false })) }),
      P("ok", { category: "indoor" }),
    ];
    const r = recommendFor([O("1", "2026-01-01", [["a", 1], ["sup", 5]])], ps);
    expect(ids(r.pickedForYou)).toEqual(["ok"]);
  });
  it("supplies-only buyer gets the featured plants top-up only, and buy again keeps the supplies", () => {
    const ps = [P("sup", { category: "supplies", featured: true }), P("f1", { featured: true }), P("n1"), P("f2", { featured: true, category: "indoor" })];
    const r = recommendFor([O("1", "2026-01-01", [["sup", 2]])], ps);
    expect(ids(r.pickedForYou)).toEqual(["f1", "f2"]);
    expect(ids(r.buyAgain)).toEqual(["sup"]);
  });
  it("ties break by the shop's featured order (featured first, then store order)", () => {
    const ps = [P("a"), P("n1"), P("f1", { featured: true }), P("n2"), P("bought")];
    const r = recommendFor([O("1", "2026-01-01", [["bought", 1]])], ps);
    expect(ids(r.pickedForYou)).toEqual(["f1", "a", "n1", "n2"]);
  });
  it("tops up with in-stock featured plants when under 4, after the category picks, no duplicates, never bought", () => {
    const fruit = (i: string) => P(i, { featured: true, category: "fruit" });
    const ps = [P("b", { category: "indoor" }), P("x", { category: "indoor" }), fruit("f1"), fruit("f2"), fruit("f3"), fruit("f4")];
    expect(ids(recommendFor([O("1", "2026-01-01", [["b", 1]])], ps).pickedForYou)).toEqual(["x", "f1", "f2", "f3", "f4"]);
    // a bought featured plant is never picked or topped up (fruit counts now; featured order breaks the tie)
    expect(ids(recommendFor([O("1", "2026-01-01", [["b", 1], ["f1", 1]])], ps).pickedForYou)).toEqual(["f2", "f3", "f4", "x"]);
  });
  it("caps both lists at 8", () => {
    const ps = Array.from({ length: 20 }, (_, i) => P(`p${i}`));
    const r = recommendFor([O("1", "2026-01-01", [["p0", 1], ["p1", 1], ["p2", 1], ["p3", 1], ["p4", 1], ["p5", 1], ["p6", 1], ["p7", 1], ["p8", 1], ["p9", 1]])], ps);
    expect(r.pickedForYou).toHaveLength(8);
    expect(r.buyAgain).toHaveLength(8);
  });
  it("buy again: newest order first, items in order, de-duplicated, in stock only", () => {
    const ps = [P("a"), P("b"), P("c"), P("out", { inStock: false })];
    const r = recommendFor([O("old", "2026-01-01", [["a", 1], ["out", 1]]), O("new", "2026-02-01", [["c", 1], ["b", 1], ["a", 1]])], ps);
    expect(ids(r.buyAgain)).toEqual(["c", "b", "a"]);
  });
  it("skips deleted products everywhere", () => {
    const r = recommendFor([O("1", "2026-01-01", [["gone", 9], ["a", 1]])], [P("a", { category: "indoor" }), P("b", { category: "indoor" })]);
    expect(ids(r.buyAgain)).toEqual(["a"]);
    expect(ids(r.pickedForYou)).toEqual(["b"]);
    expect(recommendFor([O("1", "2026-01-01", [["gone", 1]])], [P("a")])).toEqual({ pickedForYou: [], buyAgain: [] });
  });
  it("all out of stock: history but nothing qualifies gives empty lists", () => {
    const ps = [P("a", { inStock: false }), P("b", { inStock: false })];
    expect(recommendFor([O("1", "2026-01-01", [["a", 1]])], ps)).toEqual({ pickedForYou: [], buyAgain: [] });
  });
});
