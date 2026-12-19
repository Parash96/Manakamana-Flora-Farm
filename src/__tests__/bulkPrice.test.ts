import { describe, expect, it } from "vitest";
import { bulkPriceRequestSchema, planBulkPriceChange, type BulkPriceRequest } from "@/data/bulkPrice";
import { makeProduct } from "./fixtures";
import type { Product } from "@/data/types";

const req = (over: Partial<BulkPriceRequest> = {}): BulkPriceRequest => ({ category: "perennials", prices: { "pot-small": 150 }, ...over });
const withPrices = (id: string, prices: number[], over: Partial<Product> = {}) =>
  makeProduct({ id, slug: id, name: id, ...over, options: makeProduct().options.map((o, i) => ({ ...o, price: prices[i] ?? 100 })) });
const custom = (id: string, keys: string[], price = 100, over: Partial<Product> = {}) =>
  makeProduct({ id, slug: id, name: id, ...over, options: keys.map((k) => ({ key: k, label: { en: k, ne: "" }, price, inStock: true })) });

describe("bulkPriceRequestSchema", () => {
  it("accepts several sizes and a season for seasonal", () => {
    expect(bulkPriceRequestSchema.safeParse(req({ prices: { "pot-small": 100, "pot-big": 200, "jumbo-12in": 5 } })).success).toBe(true);
    expect(bulkPriceRequestSchema.safeParse(req({ category: "seasonal", subcategory: "winter" })).success).toBe(true);
    expect(bulkPriceRequestSchema.safeParse(req({ category: "supplies", prices: { standard: 99 } })).success).toBe(true);
  });
  it("rejects bad input", () => {
    const bad = (o: object) => expect(bulkPriceRequestSchema.safeParse({ ...req(), ...o }).success).toBe(false);
    bad({ prices: {} }); // at least one size
    bad({ prices: { "pot-small": 0 } });
    bad({ prices: { "pot-small": -5 } });
    bad({ prices: { "pot-small": 10.5 } });
    bad({ prices: { "pot-small": 100_001 } });
    bad({ prices: { "pot-small": Number.NaN } });
    bad({ prices: { "Pot Huge": 10 } }); // not a key shape
    bad({ prices: { "": 10 } });
    bad({ prices: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`s${i}`, 10])) });
    bad({ category: "weeds" });
    bad({ subcategory: "winter" }); // perennials have no season
    bad({ mode: "percent", prices: undefined });
  });
  it("accepts the top of the range", () => {
    expect(bulkPriceRequestSchema.safeParse(req({ prices: { "pot-small": 100_000 } })).success).toBe(true);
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

  it("sets several sizes in one go, only in the chosen section", () => {
    const plan = planBulkPriceChange(catalogue, req({ prices: { "pot-small": 150, "bag-small": 350 } }));
    expect(plan.matched).toBe(2);
    expect(plan.products.map((p) => p.id)).toEqual(["a", "b"]);
    expect(plan.rows.map((r) => [r.productId, r.optionKey, r.oldPrice, r.newPrice])).toEqual([
      ["a", "pot-small", 100, 150], ["a", "bag-small", 300, 350],
      ["b", "pot-small", 50, 150], ["b", "bag-small", 70, 350],
    ]);
    expect(plan.products[0].options.map((o) => o.price)).toEqual([150, 200, 350, 400]);
    expect(plan.rows[0]).toMatchObject({ name: "a", optionLabel: "Small pot" });
  });
  it("skips plants that lack a size", () => {
    const a = custom("a", ["small", "jumbo"]);
    const b = custom("b", ["small"]);
    const plan = planBulkPriceChange([a, b], req({ prices: { jumbo: 500, small: 90 } }));
    expect(plan.matched).toBe(2);
    expect(plan.rows.map((r) => [r.productId, r.optionKey, r.newPrice])).toEqual([["a", "small", 90], ["a", "jumbo", 500], ["b", "small", 90]]);
  });
  it("a size that no plant in the section has is an error, not a silent skip", () => {
    expect(() => planBulkPriceChange(catalogue, req({ prices: { "pot-small": 1, ghost: 5 } }))).toThrow("No plant in this section has size ghost");
  });
  it("seasonal can be narrowed to winter or summer", () => {
    const r = (sub: "winter" | "summer" | null) => planBulkPriceChange(catalogue, req({ category: "seasonal", subcategory: sub, prices: { "pot-small": 90 } })).products.map((p) => p.id);
    expect(r("winter")).toEqual(["w"]);
    expect(r(null)).toEqual(["w", "s"]);
  });
  it("leaves the reference-price flag and everything else alone, bumps updatedAt", () => {
    const now = new Date("2026-12-18T00:00:00Z");
    const [p] = planBulkPriceChange([withPrices("a", [100, 100, 100, 100], { priceIsReference: true })], req(), now).products;
    expect(p.priceIsReference).toBe(true);
    expect(p.updatedAt).toBe(now.toISOString());
    expect(p.name).toBe("a");
  });
  it("prices an unpriced (Rs. 0) option", () => {
    expect(planBulkPriceChange([withPrices("a", [0, 100, 100, 100])], req({ prices: { "pot-small": 40 } })).rows).toHaveLength(1);
  });
  it("makes no row for a price that already matches, and skips untouched products", () => {
    const plan = planBulkPriceChange([withPrices("a", [150, 100, 100, 100]), withPrices("b", [100, 100, 100, 100])], req());
    expect(plan.rows.map((r) => r.productId)).toEqual(["b"]);
    expect(plan.products.map((p) => p.id)).toEqual(["b"]);
    expect(plan.matched).toBe(2);
  });
  it("supplies have one 'standard' size", () => {
    const supply = custom("pot", ["standard"], 200, { category: "supplies" });
    const plan = planBulkPriceChange([supply], req({ category: "supplies", prices: { standard: 210 } }));
    expect(plan.rows.map((r) => r.newPrice)).toEqual([210]);
  });
  it("a key like 'constructor' is treated as an unknown size, not an inherited property", () => {
    expect(() => planBulkPriceChange(catalogue, req({ prices: { constructor: 1 } }))).toThrow("No plant in this section has size constructor");
  });
  it("the fingerprint changes when the data or the request changes, and is stable otherwise", () => {
    const a = planBulkPriceChange(catalogue, req());
    expect(planBulkPriceChange(catalogue, req()).fingerprint).toBe(a.fingerprint);
    expect(planBulkPriceChange(catalogue, req({ prices: { "pot-small": 151 } })).fingerprint).not.toBe(a.fingerprint);
    expect(planBulkPriceChange([withPrices("a", [101, 200, 300, 400]), catalogue[1]], req()).fingerprint).not.toBe(a.fingerprint);
  });
});
