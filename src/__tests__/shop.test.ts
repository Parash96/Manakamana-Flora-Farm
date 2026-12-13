import { describe, expect, it } from "vitest";
import { makeProduct } from "./fixtures";
import { PLANT_OPTIONS, type Product } from "@/data/types";
import { filterSort, lowestInStockPrice, relatedPlants } from "@/shop/query";

const opts = (prices: number[], stock: boolean[] = []) =>
  PLANT_OPTIONS.map((o, i) => ({ key: o.key, label: o.label, price: prices[i] ?? 100, inStock: stock[i] ?? true }));

const rose = makeProduct({ id: "rose", slug: "rose", name: "Rose", localName: "गुलाफ", sortOrder: 3, options: opts([500, 500, 500, 500]), createdAt: "2026-03-01T00:00:00.000Z" });
const orange = makeProduct({
  id: "orange", slug: "orange", name: "Orange", localName: "सुन्तला", scientificName: "Citrus sinensis", category: "fruit", sortOrder: 1,
  options: opts([900, 400, 300, 800], [true, true, false, true]), createdAt: "2026-05-01T00:00:00.000Z",
});
const aloe = makeProduct({ id: "aloe", slug: "aloe", name: "Aloe", localName: "घिउकुमारी", category: "indoor", sortOrder: 2, featured: true, options: opts([200, 200, 200, 200]), createdAt: "2026-01-01T00:00:00.000Z" });
const gone = makeProduct({ id: "gone", slug: "gone", name: "Zinnia Gone", localName: "जिनिया", category: "seasonal", subcategory: "summer", sortOrder: 0, inStock: false, options: opts([50, 50, 50, 50], [false, false, false, false]) });
const winter = makeProduct({ id: "pans", slug: "pansy", name: "Pansy", localName: "प्यान्जी", category: "seasonal", subcategory: "winter", sortOrder: 4, options: opts([150, 150, 150, 150]) });
const all: Product[] = [rose, orange, aloe, gone, winter];
const slugs = (ps: Product[]) => ps.map((p) => p.slug);

describe("filterSort", () => {
  it("lowest in-stock price ignores out-of-stock options", () => {
    expect(lowestInStockPrice(orange)).toBe(400);
    expect(lowestInStockPrice(gone)).toBeNull();
  });

  it("sorts by price ascending using the lowest in-stock option, out of stock last", () => {
    expect(slugs(filterSort(all, { sort: "price-asc" }))).toEqual(["pansy", "aloe", "orange", "rose", "gone"]);
  });

  it("sorts by price descending, out of stock still last", () => {
    expect(slugs(filterSort(all, { sort: "price-desc" }))).toEqual(["rose", "orange", "aloe", "pansy", "gone"]);
  });

  it("sorts by name and by newest", () => {
    expect(slugs(filterSort(all, { sort: "name" }))).toEqual(["aloe", "orange", "pansy", "rose", "gone"]);
    expect(slugs(filterSort(all, { sort: "newest" }))[0]).toBe("orange");
  });

  it("defaults to featured first, then sortOrder, out of stock last", () => {
    expect(slugs(filterSort(all, {}))).toEqual(["aloe", "orange", "rose", "pansy", "gone"]);
  });

  it("matches the local name via the search module (suntala -> Orange)", () => {
    expect(slugs(filterSort(all, { q: "suntala" }))).toEqual(["orange"]);
    expect(slugs(filterSort(all, { q: "सुन्तला" }))).toEqual(["orange"]);
  });

  it("keeps relevance order for a query but puts out-of-stock plants last", () => {
    const a = makeProduct({ id: "a", slug: "a", name: "Rose Gone", localName: "x", inStock: false, options: opts([1, 1, 1, 1], [false, false, false, false]) });
    const b = makeProduct({ id: "b", slug: "b", name: "Garden Rose", localName: "y" });
    expect(slugs(filterSort([a, b], { q: "rose" }))).toEqual(["b", "a"]);
  });

  it("treats a plant whose options are all off as out of stock even when the plant is on", () => {
    const off = makeProduct({ id: "off", slug: "off", name: "Off", sortOrder: 0, inStock: true, options: opts([1, 1, 1, 1], [false, false, false, false]) });
    expect(slugs(filterSort([off, rose], {}))).toEqual(["rose", "off"]);
    expect(filterSort([off], { inStockOnly: true })).toHaveLength(0);
  });

  it("filters by category and subcategory", () => {
    expect(slugs(filterSort(all, { category: "seasonal", sub: "winter" }))).toEqual(["pansy"]);
    expect(slugs(filterSort(all, { category: "seasonal" }))).toEqual(["pansy", "gone"]);
  });

  it("inStockOnly hides plants with no in-stock option", () => {
    expect(slugs(filterSort(all, { inStockOnly: true }))).not.toContain("gone");
    expect(filterSort(all, { inStockOnly: true })).toHaveLength(4);
  });
});

describe("relatedPlants", () => {
  it("is the same category, excludes self, max 4", () => {
    const many = Array.from({ length: 7 }, (_, i) => makeProduct({ id: `p${i}`, slug: `p${i}`, category: "perennials", sortOrder: i }));
    const other = makeProduct({ id: "x", slug: "x", category: "fruit" });
    const r = relatedPlants([...many, other], many[0]);
    expect(r).toHaveLength(4);
    expect(r.every((p) => p.category === "perennials" && p.id !== "p0")).toBe(true);
  });
});
