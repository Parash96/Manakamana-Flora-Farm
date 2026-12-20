import { describe, expect, it } from "vitest";
import imageLoader from "@/lib/imageLoader";

describe("image loader", () => {
  it("picks the smallest product variant at least as wide as requested, up to 1600", () => {
    expect(imageLoader({ src: "/img/products/rose-960.webp", width: 640 })).toBe("/img/products/rose-960.webp");
    expect(imageLoader({ src: "/img/products/rose-960.webp", width: 3840 })).toBe("/img/products/rose-1600.webp");
    expect(imageLoader({ src: "https://x.supabase.co/storage/v1/object/public/products/rose-1-960.jpg", width: 400 })).toBe("https://x.supabase.co/storage/v1/object/public/products/rose-1-480.jpg");
  });

  it("serves category photos up to their 2400 px variant", () => {
    expect(imageLoader({ src: "/img/categories/fruit-1600.webp", width: 2048 })).toBe("/img/categories/fruit-2400.webp");
    expect(imageLoader({ src: "/img/categories/fruit-1600.webp", width: 750 })).toBe("/img/categories/fruit-960.webp");
  });

  it("passes other images through", () => {
    expect(imageLoader({ src: "/hero/orchid-poster-1200.webp", width: 640 })).toBe("/hero/orchid-poster-1200.webp");
  });
});
