import type { Metadata } from "next";
import { localePath } from "@/i18n/paths";
import type { Lang } from "@/i18n/t";

/** Public origin, no trailing slash. SITE_URL in production; localhost for development. */
export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Absolute public URL of a language-less path ("/shop") in a language (English unprefixed, Nepali under /ne). */
export function absoluteUrl(lang: Lang, path: string): string {
  const p = localePath(lang, path);
  return `${siteUrl()}${p === "/" ? "" : p}`;
}

/** hreflang alternates for a language-less path: en, ne and x-default (English). */
export function alternatesFor(path: string): Record<string, string> {
  const en = absoluteUrl("en", path);
  return { en, ne: absoluteUrl("ne", path), "x-default": en };
}

export const DEFAULT_OG_IMAGE = { url: "/og-base.png", width: 1200, height: 630, alt: "Plant House Manakamana Nursery" };

interface PageMeta {
  lang: Lang;
  /** Language-less path, e.g. "/shop/fruit". */
  path: string;
  title: string;
  description: string;
  /** Share image instead of the default: plant pages pass their photo's 1200x630 "-og.jpg" crop. */
  ogImage?: { url: string; alt: string };
  /** Title already contains the brand, so the layout template must not append it. */
  absoluteTitle?: boolean;
}

/** Title, description, canonical, hreflang alternates, Open Graph and Twitter card for a public page. */
export function pageMetadata({ lang, path, title, description, ogImage, absoluteTitle }: PageMeta): Metadata {
  const url = absoluteUrl(lang, path);
  const image = ogImage ? { ...ogImage, width: DEFAULT_OG_IMAGE.width, height: DEFAULT_OG_IMAGE.height } : DEFAULT_OG_IMAGE;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: alternatesFor(path) },
    openGraph: {
      type: "website",
      siteName: "Plant House Manakamana Nursery",
      locale: lang === "ne" ? "ne_NP" : "en_US",
      title,
      description,
      url,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

/** Pages that must not be indexed (cart, checkout, wishlist, order receipts). */
export const NOINDEX: Metadata["robots"] = { index: false, follow: false };
