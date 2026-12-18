import { plantInStock } from "@/data/stock";
import type { Product, Settings } from "@/data/types";
import { NURSERY_GEO, siteFallback } from "@/config/site";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { absoluteUrl, siteUrl } from "./metadata";

const STREET = "Chauthe";

/** Store / LocalBusiness for every page. Phone and hours are included only when set in admin. */
export function storeJsonLd(settings: Settings, lang: Lang): Record<string, unknown> {
  const phone = settings.phone.trim();
  const hours = (settings.hours[lang] || settings.hours.en || "").trim();
  const street = settings.address.trim() || siteFallback.location;
  const sameAs = Object.values(settings.social)
    .map((u) => u.trim())
    .filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": ["Store", "LocalBusiness"],
    "@id": `${siteUrl()}/#store`,
    name: siteFallback.name,
    description: t("seo.homeDesc", lang),
    url: absoluteUrl(lang, "/"),
    logo: `${siteUrl()}/logo.svg`,
    image: `${siteUrl()}/og-base.png`,
    address: {
      "@type": "PostalAddress",
      streetAddress: street.includes(STREET) ? street : `${STREET}, ${street}`,
      addressLocality: "Pokhara",
      addressRegion: "Gandaki Province",
      addressCountry: "NP",
    },
    geo: { "@type": "GeoCoordinates", ...NURSERY_GEO },
    ...(phone ? { telephone: phone } : {}),
    ...(hours ? { openingHours: hours } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** Product with an AggregateOffer over the size options; availability follows live stock. */
export function productJsonLd(p: Product, lang: Lang): Record<string, unknown> {
  const prices = p.options.map((o) => o.price).filter((n) => n > 0);
  const available = plantInStock(p) && p.options.some((o) => o.inStock);
  const url = absoluteUrl(lang, `/plants/${p.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: lang === "ne" ? p.localName || p.name : p.name,
    alternateName: lang === "ne" ? p.name : p.localName || undefined,
    description: p.shortDescription || p.description,
    url,
    sku: p.id,
    category: t(`cat.${p.category}` as DictKey, lang),
    image: p.images.map((i) => (/^https?:/.test(i.url) ? i.url : `${siteUrl()}${i.url}`)),
    brand: { "@type": "Brand", name: siteFallback.name },
    ...(prices.length
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "NPR",
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: p.options.length,
            availability: available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            url,
          },
        }
      : {}),
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; url: string }>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.url })),
  };
}
