import { describe, it, expect } from "vitest";
import { dict } from "@/i18n/dict";
import { t } from "@/i18n/t";

describe("i18n", () => {
  it("translates nav.shop to Nepali", () => {
    const ne = t("nav.shop", "ne");
    expect(ne).not.toBe("");
    expect(ne).not.toBe(t("nav.shop", "en"));
  });
  it("has every en key in ne", () => {
    for (const k of Object.keys(dict.en)) {
      expect(dict.ne).toHaveProperty(k);
      expect((dict.ne as Record<string, string>)[k]).not.toBe("");
    }
  });
  it("interpolates vars", () =>
    expect(t("common.itemsCount", "en", { n: 3 })).toContain("3"));
});
