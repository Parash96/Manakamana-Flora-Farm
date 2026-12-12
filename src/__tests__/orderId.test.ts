import { describe, expect, it } from "vitest";
import { nepalDateKey, orderIdFor } from "@/lib/orderId";

describe("orderId", () => {
  it("uses the Nepal day boundary (UTC+5:45)", () => {
    expect(nepalDateKey(new Date("2026-12-13T18:14:00Z"))).toBe("20261213");
    expect(nepalDateKey(new Date("2026-12-13T18:15:00Z"))).toBe("20261214");
  });
  it("pads the sequence to 4 digits", () => {
    const id = orderIdFor(new Date("2026-12-13T06:00:00Z"), 42);
    expect(id).toBe("MFF-20261213-0042");
    expect(id.endsWith("-0042")).toBe(true);
  });
});
