import { describe, expect, it } from "vitest";
import { buildSeedProducts } from "@/data/seed/index";
import { buildSearchIndex, suggest } from "@/search/index";

const index = buildSearchIndex(buildSeedProducts());

describe("search suggestions", () => {
  it("matches a romanised local name: 'chameli' finds Jasmine first", () => {
    expect(suggest(index, "chameli", "en")[0]?.name).toBe("Jasmine");
  });

  it("matches Devanagari as typed: 'सयपत्री' finds Marigold", () => {
    expect(suggest(index, "सयपत्री", "ne")[0]?.name).toBe("Marigold");
  });

  it("matches the scientific name: 'ficus lyrata' finds Fiddle Leaf Fig only", () => {
    const res = suggest(index, "ficus lyrata", "en");
    expect(res[0]?.name).toBe("Fiddle Leaf Fig");
    expect(res.map((r) => r.name)).not.toContain("Rubber Plant");
  });

  it("is case and diacritic insensitive for Latin and ranks name prefixes first", () => {
    expect(suggest(index, "MÖNSTERA", "en")[0]?.slug).toBe("monstera-deliciosa");
    expect(suggest(index, "suntala", "en")[0]?.name).toBe("Orange");
  });

  it("matches the category label in the chosen language and respects the limit", () => {
    const fruit = suggest(index, "fruit plants", "en", 3);
    expect(fruit).toHaveLength(3);
    for (const r of fruit) expect(r.category).toBe("fruit");
    expect(suggest(index, "फलफूल", "ne", 50).every((r) => r.category === "fruit")).toBe(true);
  });

  it("returns nothing for a blank query and keeps entries small", () => {
    expect(suggest(index, "  ", "en")).toEqual([]);
    expect(Object.keys(index[0]).sort()).toEqual(["category", "image", "localName", "name", "scientificName", "slug"]);
  });
});
