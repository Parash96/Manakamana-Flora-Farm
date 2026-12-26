import { describe, expect, it } from "vitest";
import { buildSeedProducts } from "@/data/seed";
import { productSchema } from "@/data/schemas";
import { PLANT_OPTIONS } from "@/data/types";

const NAMES = [
  "Bougainvillea", "Hibiscus", "Jasmine", "Ixora", "Lavender", "Daylily", "Rosemary", "Rose", "Gardenia", "Plumeria",
  "Marigold", "Petunia", "Pansy", "Calendula", "Dianthus", "Snapdragon", "Chrysanthemum", "Dahlia", "Verbena", "Gazania", "Godetia", "Aster", "Cineraria", "Bonanza Marigold",
  "Zinnia", "Cosmos", "Sunflower", "Portulaca", "Salvia", "Vinca",
  "Money Plant", "Snake Plant", "Areca Palm", "Monstera Deliciosa", "Peace Lily", "ZZ Plant", "Rubber Plant",
  "Fiddle Leaf Fig", "Croton", "Aglaonema", "Calathea", "Ferns", "Succulents & Cacti", "Bonsai",
  "Mango", "Lemon", "Orange", "Guava", "Pomegranate", "Avocado", "Kiwi", "Litchi", "Papaya", "Dragon Fruit", "Banana", "Persimmon",
];
const MULT: Record<string, number> = { "bag-small": 1, "bag-big-7in": 1.4, "pot-small": 1.8, "pot-big": 2.6 };
const round10 = (n: number) => Math.round(n / 10) * 10;

describe("seed catalog", () => {
  const all = buildSeedProducts();
  const plants = all.filter((p) => p.category !== "supplies");

  it("has exactly the 56 named plants", () => {
    expect(NAMES).toHaveLength(56);
    expect(plants).toHaveLength(56);
    expect(plants.map((p) => p.name).sort()).toEqual([...NAMES].sort());
  });

  it("splits categories as briefed", () => {
    const n = (c: string, s?: string) => plants.filter((p) => p.category === c && (!s || p.subcategory === s)).length;
    expect([n("perennials"), n("seasonal", "winter"), n("seasonal", "summer"), n("indoor"), n("fruit")]).toEqual([10, 14, 6, 14, 12]);
  });

  it("plants have the four options priced by multipliers", () => {
    for (const p of plants) {
      expect(p.options.map((o) => o.key).sort()).toEqual(PLANT_OPTIONS.map((o) => o.key).sort());
      const base = p.options.find((o) => o.key === "bag-small")!.price;
      for (const o of p.options) expect(o.price).toBe(round10(base * MULT[o.key]));
    }
  });

  it("has 7 supply products", () => {
    const s = all.filter((p) => p.category === "supplies");
    expect(s).toHaveLength(7);
    expect(s.find((p) => p.name === "Plastic Pots")!.options).toHaveLength(3);
  });

  it("all pass zod, reference prices, unique slugs, images with alt", () => {
    for (const p of all) {
      expect(productSchema.safeParse(p).success, p.slug).toBe(true);
      expect(p.priceIsReference).toBe(true);
      expect(p.images.length).toBeGreaterThanOrEqual(1);
      expect(p.images.every((i) => i.alt.length > 0)).toBe(true);
    }
    expect(new Set(all.map((p) => p.slug)).size).toBe(all.length);
  });

  it("has 6-10 featured and no pinned Plant of the Day (it rotates daily)", () => {
    const f = all.filter((p) => p.featured).length;
    expect(f).toBeGreaterThanOrEqual(6);
    expect(f).toBeLessThanOrEqual(10);
    expect(all.filter((p) => p.plantOfTheMonth)).toHaveLength(0);
  });
});
