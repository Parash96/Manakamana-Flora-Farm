import { describe, expect, it } from "vitest";
import { makeProduct } from "./fixtures";
import { nepalDayNumber, nextNepalMidnight } from "@/lib/orderId";
import { pickPlantOfDay, plantOfDayPool } from "@/shop/plantOfDay";

const img = [{ url: "/img/products/x-960.webp", alt: "x" }];
const plants = Array.from({ length: 6 }, (_, i) =>
  makeProduct({ id: `p${i}`, slug: `plant-${i}`, name: `Plant ${i}`, images: img, category: i % 2 ? "indoor" : "perennials" }),
);
/** 2026-12-13 10:00 in Nepal (04:15 UTC). */
const day = (d: number, h = 10, m = 0) => new Date(Date.UTC(2026, 11, d, h - 5, m - 45));

describe("Nepal day helpers", () => {
  it("rolls over at Nepal midnight (18:15 UTC), not UTC midnight", () => {
    const before = new Date(Date.UTC(2026, 11, 13, 18, 14, 59));
    const after = new Date(Date.UTC(2026, 11, 13, 18, 15, 0));
    expect(nepalDayNumber(after) - nepalDayNumber(before)).toBe(1);
    expect(nextNepalMidnight(before).toISOString()).toBe("2026-12-13T18:15:00.000Z");
    expect(nextNepalMidnight(after).toISOString()).toBe("2026-12-14T18:15:00.000Z");
  });
});

describe("plant of the day", () => {
  it("is stable all day and keyed by the Nepal date", () => {
    const morning = pickPlantOfDay(plants, day(13, 0, 1));
    const night = pickPlantOfDay(plants, day(13, 23, 59));
    expect(morning?.id).toBeDefined();
    expect(night?.id).toBe(morning?.id);
    // Input order does not matter.
    expect(pickPlantOfDay([...plants].reverse(), day(13))?.id).toBe(morning?.id);
  });

  it("changes at Nepal midnight and never repeats yesterday's plant", () => {
    const before = new Date(Date.UTC(2026, 11, 13, 18, 14, 59));
    const after = new Date(Date.UTC(2026, 11, 13, 18, 15, 0));
    expect(pickPlantOfDay(plants, after)?.id).not.toBe(pickPlantOfDay(plants, before)?.id);
    for (let d = 1; d < 120; d++) {
      const a = pickPlantOfDay(plants, new Date(Date.UTC(2026, 0, d, 6)));
      const b = pickPlantOfDay(plants, new Date(Date.UTC(2026, 0, d + 1, 6)));
      expect(b?.id).not.toBe(a?.id);
    }
  });

  it("visits every eligible plant over time", () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 60; d++) seen.add(pickPlantOfDay(plants, new Date(Date.UTC(2026, 2, d, 6)))!.id);
    expect(seen.size).toBe(plants.length);
  });

  it("only picks in-stock plants with photos (no supplies)", () => {
    const pool = plantOfDayPool([
      ...plants.slice(0, 2),
      makeProduct({ id: "out", images: img, inStock: false }),
      makeProduct({ id: "opts-out", images: img, options: plants[0].options.map((o) => ({ ...o, inStock: false })) }),
      makeProduct({ id: "nophoto", images: [] }),
      makeProduct({ id: "pot", images: img, category: "supplies" }),
    ]);
    expect(pool.map((p) => p.id)).toEqual(["p0", "p1"]);
    for (let d = 1; d < 30; d++) {
      expect(["p0", "p1"]).toContain(pickPlantOfDay([...pool, makeProduct({ id: "out", images: img, inStock: false })], new Date(Date.UTC(2026, 4, d, 6)))?.id);
    }
  });

  it("the owner's pinned plant wins", () => {
    const pinned = makeProduct({ id: "pin", images: img, plantOfTheMonth: true });
    for (let d = 1; d < 10; d++) expect(pickPlantOfDay([...plants, pinned], new Date(Date.UTC(2026, 6, d, 6)))?.id).toBe("pin");
  });

  it("returns null when nothing qualifies", () => {
    expect(pickPlantOfDay([makeProduct({ images: [] })], day(13))).toBeNull();
  });
});
