import { describe, expect, it } from "vitest";
import { bulkPriceRequestSchema, newPrice, planBulkPriceChange, type BulkPriceRequest } from "@/data/bulkPrice";
import { makeProduct } from "./fixtures";
import type { Product } from "@/data/types";

const req = (over: Partial<BulkPriceRequest> = {}): BulkPriceRequest => ({ category: "perennials", optionKey: "all", mode: "percent", value: 10, ...over });
const withPrices = (id: string, prices: number[], over: Partial<Product> = {}) =>
  makeProduct({ id, slug: id, name: id, ...over, options: makeProduct().options.map((o, i) => ({ ...o, price: prices[i] ?? 100 })) });

describe("newPrice", () => {
  it("percent, amount and exact set; whole rupees; never below 1", () => {
    expect(newPrice(150, { mode: "percent", value: 10 })).toBe(165);
    expect(newPrice(155, { mode: "percent", value: 10 })).toBe(171); // 170.5 rounds up
    expect(newPrice(100, { mode: "percent", value: -10 })).toBe(90);
    expect(newPrice(100, { mode: "percent", value: -90 })).toBe(10);
    expect(newPrice(5, { mode: "percent", value: -90 })).toBe(1);
    expect(newPrice(100, { mode: "amount", value: 25 })).toBe(125);
    expect(newPrice(100, { mode: "amount", value: -500 })).toBe(1);
    expect(newPrice(100, { mode: "set", value: 80 })).toBe(80);
  });
});

describe("bulkPriceRequestSchema", () => {
  it("accepts sane requests", () => {
    expect(bulkPriceRequestSchema.safeParse(req()).success).toBe(true);
    expect(bulkPriceRequestSchema.safeParse(req({ category: "seasonal", subcategory: "winter", optionKey: "pot-big", mode: "set", value: 50 })).success).toBe(true);
  });
  it("rejects zero, out-of-range, fractional exact prices, bad sections and options", () => {
    const bad = (o: object) => expect(bulkPriceRequestSchema.safeParse({ ...req(), ...o }).success).toBe(false);
    bad({ value: 0 });
    bad({ value: -95 });
    bad({ value: 501 });
    bad({ mode: "amount", value: 100_001 });
    bad({ mode: "set", value: 0 });
    bad({ mode: "set", value: 10.5 });
    bad({ value: Number.NaN });
    bad({ category: "weeds" });
    bad({ optionKey: "Pot Huge" }); // not a key shape
    bad({ optionKey: "" });
    bad({ subcategory: "winter" }); // perennials have no season
  });
  it("accepts any well-formed size key, e.g. a custom one", () => {
    expect(bulkPriceRequestSchema.safeParse(req({ optionKey: "jumbo-12in" })).success).toBe(true);
    expect(bulkPriceRequestSchema.safeParse(req({ category: "supplies", optionKey: "standard" })).success).toBe(true);
  });
});

describe("planBulkPriceChange with custom sizes", () => {
  const custom = (id: string, keys: string[], price = 100) =>
    makeProduct({ id, slug: id, options: keys.map((k) => ({ key: k, label: { en: k, ne: "" }, price, inStock: true })) });
  it("changes only the chosen custom size and skips plants that lack it", () => {
    const a = custom("a", ["small", "jumbo"]);
    const b = custom("b", ["small"]);
    const plan = planBulkPriceChange([a, b], req({ optionKey: "jumbo", mode: "set", value: 500 }));
    expect(plan.matched).toBe(2);
    expect(plan.rows.map((r) => [r.productId, r.optionKey, r.newPrice])).toEqual([["a", "jumbo", 500]]);
  });
  it("'all' covers every custom size", () => {
    const plan = planBulkPriceChange([custom("a", ["x", "y", "z"])], req({ mode: "amount", value: 10 }));
    expect(plan.rows).toHaveLength(3);
  });
});

describe("planBulkPriceChange", () => {
  const catalogue = [
    withPrices("a", [100, 200, 300, 400]),
    withPrices("b", [50, 60, 70, 80]),
    withPrices("w", [100, 100, 100, 100], { category: "seasonal", subcategory: "winter" }),
    withPrices("s", [100, 100, 100, 100], { category: "seasonal", subcategory: "summer" }),
    withPrices("i", [100, 100, 100, 100], { category: "indoor" }),
  ];

  it("changes only the chosen section and reports old -> new for every size", () => {
    const plan = planBulkPriceChange(catalogue, req({ value: 10 }));
    expect(plan.matched).toBe(2);
    expect(plan.products.map((p) => p.id)).toEqual(["a", "b"]);
    expect(plan.rows).toHaveLength(8);
    expect(plan.rows[0]).toEqual({ productId: "a", name: "a", optionKey: "pot-small", optionLabel: "Small pot", oldPrice: 100, newPrice: 110 });
    expect(plan.products[0].options.map((o) => o.price)).toEqual([110, 220, 330, 440]);
  });
  it("one size only", () => {
    const plan = planBulkPriceChange(catalogue, req({ optionKey: "bag-small", mode: "amount", value: -20 }));
    expect(plan.rows.map((r) => [r.productId, r.optionKey, r.oldPrice, r.newPrice])).toEqual([["a", "bag-small", 300, 280], ["b", "bag-small", 70, 50]]);
    expect(plan.products[0].options.map((o) => o.price)).toEqual([100, 200, 280, 400]);
  });
  it("seasonal can be narrowed to winter or summer", () => {
    expect(planBulkPriceChange(catalogue, req({ category: "seasonal", subcategory: "winter", mode: "set", value: 90 })).products.map((p) => p.id)).toEqual(["w"]);
    expect(planBulkPriceChange(catalogue, req({ category: "seasonal" })).products.map((p) => p.id)).toEqual(["w", "s"]);
  });
  it("leaves the reference-price flag and everything else alone, bumps updatedAt", () => {
    const now = new Date("2026-12-18T00:00:00Z");
    const [p] = planBulkPriceChange([withPrices("a", [100, 100, 100, 100], { priceIsReference: true })], req(), now).products;
    expect(p.priceIsReference).toBe(true);
    expect(p.updatedAt).toBe(now.toISOString());
    expect(p.name).toBe("a");
  });
  it("skips unpriced options for percent/amount but prices them with set", () => {
    const free = [withPrices("a", [0, 100, 100, 100])];
    expect(planBulkPriceChange(free, req()).rows.map((r) => r.optionKey)).toEqual(["pot-big", "bag-small", "bag-big-7in"]);
    expect(planBulkPriceChange(free, req({ mode: "set", value: 40 })).rows).toHaveLength(4);
  });
  it("makes no row for a price that does not change, and skips products with no change", () => {
    const plan = planBulkPriceChange([withPrices("a", [100, 100, 100, 100])], req({ mode: "set", value: 100 }));
    expect(plan.rows).toEqual([]);
    expect(plan.products).toEqual([]);
    expect(plan.matched).toBe(1);
  });
  it("supplies (one 'standard' option) change with all options", () => {
    const supply = makeProduct({ id: "pot", slug: "pot", category: "supplies", options: [{ key: "standard", label: { en: "Standard", ne: "" }, price: 200, inStock: true }] });
    const plan = planBulkPriceChange([supply], req({ category: "supplies", mode: "percent", value: 5 }));
    expect(plan.rows.map((r) => r.newPrice)).toEqual([210]);
  });
  it("skips options a product does not have", () => {
    const odd = makeProduct({ id: "o", slug: "o", category: "supplies", options: [{ key: "standard", label: { en: "Standard", ne: "" }, price: 200, inStock: true }] });
    expect(planBulkPriceChange([odd], req({ category: "supplies" }) ).rows).toHaveLength(1);
  });
  it("the fingerprint changes when the data or the request changes, and is stable otherwise", () => {
    const a = planBulkPriceChange(catalogue, req());
    expect(planBulkPriceChange(catalogue, req()).fingerprint).toBe(a.fingerprint);
    expect(planBulkPriceChange(catalogue, req({ value: 11 })).fingerprint).not.toBe(a.fingerprint);
    expect(planBulkPriceChange([withPrices("a", [101, 200, 300, 400]), catalogue[1]], req()).fingerprint).not.toBe(a.fingerprint);
  });
});
