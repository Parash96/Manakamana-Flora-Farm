import { describe, it, expect } from "vitest";
import { formatNpr } from "@/lib/money";
import { formatNumber } from "@/i18n/formatNumber";

describe("formatNpr", () => {
  it("formats English", () => expect(formatNpr(1250, "en")).toBe("Rs. 1,250"));
  it("formats Nepali", () => expect(formatNpr(1250, "ne")).toBe("रु. १,२५०"));
  it("uses lakh grouping in Nepali", () =>
    expect(formatNpr(700000, "ne")).toBe("रु. ७,००,०००"));
});

describe("formatNumber", () => {
  it("handles small numbers and zero", () => {
    expect(formatNumber(0, "ne")).toBe("०");
    expect(formatNumber(999, "en")).toBe("999");
  });
});
