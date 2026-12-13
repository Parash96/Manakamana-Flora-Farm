import { describe, expect, it } from "vitest";
import imageLoader from "@/lib/imageLoader";

describe("image loader", () => {
  it("picks the smallest product variant at least as wide as requested, up to 1600", () => {
    expect(imageLoader({ src: "/img/products/rose-960.webp", width: 640 })).toBe("/img/products/rose-960.webp");
    expect(imageLoader({ src: "/img/products/rose-960.webp", width: 3840 })).toBe("/img/products/rose-1600.webp");
  });

  it("serves category photos up to their 2400 px variant", () => {
    expect(imageLoader({ src: "/img/categories/fruit-1600.webp", width: 2048 })).toBe("/img/categories/fruit-2400.webp");
    expect(imageLoader({ src: "/img/categories/fruit-1600.webp", width: 750 })).toBe("/img/categories/fruit-960.webp");
  });

  it("passes other images through", () => {
    expect(imageLoader({ src: "/hero/hero-still-1920.webp", width: 640 })).toBe("/hero/hero-still-1920.webp");
  });
});
