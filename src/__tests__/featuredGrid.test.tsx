import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { makeProduct } from "./fixtures";
import { toCardProduct } from "@/shop/cardProduct";
import { ShopProviders } from "@/components/ShopProviders";
import { toCatalog } from "@/shop/catalog";
import type { Lang } from "@/i18n/t";
import { FEATURED_PAGE, FeaturedGrid } from "@/components/home/FeaturedGrid";

const plants = (n: number) => Array.from({ length: n }, (_, i) => makeProduct({ id: `p${i}`, slug: `p${i}`, name: `Plant ${i}` }));
function show(n: number, lang: Lang = "en") {
  const ps = plants(n);
  render(
    <ShopProviders lang={lang} catalog={toCatalog(ps)}>
      <FeaturedGrid products={ps.map(toCardProduct)} lang={lang} />
    </ShopProviders>,
  );
}

describe("FeaturedGrid", () => {
  it("shows 15 plants, then 15 more per See more, and hides the button when all are shown", async () => {
    expect(FEATURED_PAGE).toBe(15);
    show(32);
    expect(screen.getAllByRole("article")).toHaveLength(15);
    await userEvent.click(screen.getByRole("button", { name: "See more plants" }));
    expect(screen.getAllByRole("article")).toHaveLength(30);
    await userEvent.click(screen.getByRole("button", { name: "See more plants" }));
    expect(screen.getAllByRole("article")).toHaveLength(32);
    expect(screen.queryByRole("button", { name: "See more plants" })).not.toBeInTheDocument();
  }, 20_000); // renders 32 cards with clicks: slow when the whole suite runs in parallel
  it("has no See more button when 15 or fewer plants", () => {
    show(15, "ne");
    expect(screen.getAllByRole("article")).toHaveLength(15);
    expect(screen.queryByRole("button", { name: "थप बिरुवा हेर्नुहोस्" })).not.toBeInTheDocument();
  });
});
