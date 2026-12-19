import { describe, expect, it } from "vitest";
import { buildOrchid } from "./orchid";

describe("buildOrchid", () => {
  const o = buildOrchid();

  it("has 7-10 blooms per spike, shrinking toward the tip, and 1-3 buds at the end", () => {
    expect(o.stats.bloomScales.length).toBeGreaterThanOrEqual(1);
    for (const scales of o.stats.bloomScales) {
      expect(scales.length).toBeGreaterThanOrEqual(7);
      expect(scales.length).toBeLessThanOrEqual(10);
      expect(scales[scales.length - 1]).toBeLessThan(scales[0] * 0.7);
    }
    for (const b of o.stats.buds) {
      expect(b).toBeGreaterThanOrEqual(1);
      expect(b).toBeLessThanOrEqual(3);
    }
  });

  it("has 5 sepals/petals per bloom and is deterministic", () => {
    const blooms = o.stats.bloomScales.reduce((n, s) => n + s.length, 0);
    expect(o.petals.length).toBe(blooms * 5);
    expect(buildOrchid().petals[3].m.elements).toEqual(o.petals[3].m.elements);
  });
});
