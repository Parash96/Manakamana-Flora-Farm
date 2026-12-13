import type { MetadataRoute } from "next";
import { getStore } from "@/data/store";
import { CATEGORIES } from "@/data/types";
import { LANGS } from "@/i18n/paths";
import { absoluteUrl, alternatesFor } from "@/seo/metadata";

// Plants added in admin should appear without a redeploy.
export const revalidate = 3600;

/** Every public page in both languages, each with its hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getStore().listProducts();
  const paths = [
    "/",
    "/shop",
    ...CATEGORIES.map((c) => `/shop/${c}`),
    "/about",
    "/contact",
    "/credits",
    ...products.map((p) => `/plants/${p.slug}`),
  ];
  return paths.flatMap((path) =>
    LANGS.map((lang) => ({
      url: absoluteUrl(lang, path),
      alternates: { languages: alternatesFor(path) },
    })),
  );
}
