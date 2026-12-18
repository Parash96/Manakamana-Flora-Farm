import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { __setStoreForTests, type DataStore } from "@/data/store";
import { CATEGORIES, PLANT_OPTIONS, type Product, type Settings } from "@/data/types";
import { breadcrumbJsonLd, productJsonLd, storeJsonLd } from "@/seo/jsonld";
import { JsonLd } from "@/seo/JsonLdScript";
import { absoluteUrl, alternatesFor, pageMetadata } from "@/seo/metadata";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { generateMetadata as homeMeta } from "@/app/[lang]/page";
import { generateMetadata as plantMeta } from "@/app/[lang]/plants/[slug]/page";
import { generateMetadata as aboutMeta } from "@/app/[lang]/about/page";

const SITE = "https://shop.example";
beforeEach(() => {
  process.env.SITE_URL = SITE;
});
afterEach(() => {
  delete process.env.SITE_URL;
  __setStoreForTests(undefined);
});

const priced = (prices: number[], over: Partial<Product> = {}) =>
  makeProduct({
    options: PLANT_OPTIONS.map((o, i) => ({ key: o.key, label: o.label, price: prices[i], inStock: true })),
    ...over,
  });

describe("Product JSON-LD", () => {
  it("is a Product with an NPR AggregateOffer over the option prices", () => {
    const j = productJsonLd(priced([1400, 1960, 2520, 3640]), "en") as Record<string, any>;
    expect(j["@type"]).toBe("Product");
    expect(j.offers["@type"]).toBe("AggregateOffer");
    expect(j.offers).toMatchObject({ priceCurrency: "NPR", lowPrice: 1400, highPrice: 3640, offerCount: 4 });
    expect(j.offers.availability).toMatch(/InStock$/);
    expect(j.url).toBe(`${SITE}/plants/rose`);
  });

  it("is OutOfStock when the plant or every option is out, InStock while one option is on", () => {
    const base = priced([100, 200, 300, 400]);
    expect((productJsonLd({ ...base, inStock: false }, "en") as any).offers.availability).toMatch(/OutOfStock$/);
    const allOff = { ...base, options: base.options.map((o) => ({ ...o, inStock: false })) };
    expect((productJsonLd(allOff, "en") as any).offers.availability).toMatch(/OutOfStock$/);
    const oneOn = { ...base, options: base.options.map((o, i) => ({ ...o, inStock: i === 2 })) };
    expect((productJsonLd(oneOn, "en") as any).offers.availability).toMatch(/InStock$/);
  });

  it("uses the Nepali name first in ne and the /ne URL", () => {
    const j = productJsonLd(priced([1, 2, 3, 4]), "ne") as Record<string, any>;
    expect(j.name).toBe("गुलाफ");
    expect(j.url).toBe(`${SITE}/ne/plants/rose`);
  });
});

describe("Store JSON-LD", () => {
  it("has the Chauthe address, Pokhara, NP, geo and omits phone and hours while blank", () => {
    const j = storeJsonLd(defaultSettings(), "en") as Record<string, any>;
    expect(j["@type"]).toContain("Store");
    expect(j.address).toMatchObject({ addressLocality: "Pokhara", addressCountry: "NP" });
    expect(j.address.streetAddress).toContain("Chauthe");
    expect(j.name).toBe("Plant House Manakamana Nursery");
    expect(j.geo).toMatchObject({ "@type": "GeoCoordinates", latitude: 28.1928, longitude: 84.019 });
    expect(j.url).toBe(SITE);
    expect(j.logo).toBe(`${SITE}/logo.svg`);
    expect(j.image).toBe(`${SITE}/og-base.png`);
    expect(j).not.toHaveProperty("telephone");
    expect(j).not.toHaveProperty("openingHours");
  });

  it("includes telephone and hours once set", () => {
    const s: Settings = { ...defaultSettings(), phone: "9812345678", hours: { en: "Daily 8-5", ne: "" } };
    const j = storeJsonLd(s, "en") as Record<string, any>;
    expect(j.telephone).toBe("9812345678");
    expect(j.openingHours).toBe("Daily 8-5");
  });
});

describe("BreadcrumbList and the script tag", () => {
  it("numbers the trail from 1", () => {
    const j = breadcrumbJsonLd([{ name: "A", url: "u1" }, { name: "B", url: "u2" }]) as any;
    expect(j.itemListElement.map((i: any) => i.position)).toEqual([1, 2]);
  });

  it("escapes < so a value cannot close the script tag", () => {
    const html = renderToStaticMarkup(createElement(JsonLd, { data: { name: "</script><b>x" } }));
    expect(html).toContain('type="application/ld+json"');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain("\\u003c/script>");
  });
});

describe("hreflang and canonical", () => {
  it("lists en, ne and x-default (English) with public URLs", () => {
    expect(alternatesFor("/shop")).toEqual({ en: `${SITE}/shop`, ne: `${SITE}/ne/shop`, "x-default": `${SITE}/shop` });
    expect(alternatesFor("/")).toEqual({ en: SITE, ne: `${SITE}/ne`, "x-default": SITE });
    expect(absoluteUrl("ne", "/")).toBe(`${SITE}/ne`);
  });

  it("pageMetadata sets the canonical to the page's own language", () => {
    const m = pageMetadata({ lang: "ne", path: "/about", title: "T", description: "D" });
    expect(m.alternates?.canonical).toBe(`${SITE}/ne/about`);
    expect(m.alternates?.languages).toMatchObject({ en: `${SITE}/about`, ne: `${SITE}/ne/about` });
    expect(m.openGraph).toMatchObject({ locale: "ne_NP", url: `${SITE}/ne/about` });
  });

  it("home title contains Plant Nursery in Pokhara, in both languages' alternates", async () => {
    const m = await homeMeta({ params: Promise.resolve({ lang: "en" }) } as Parameters<typeof homeMeta>[0]);
    expect(JSON.stringify(m.title)).toContain("Plant Nursery in Pokhara");
    expect(m.alternates?.languages).toHaveProperty("x-default", SITE);
    const about = await aboutMeta({ params: Promise.resolve({ lang: "en" }) } as Parameters<typeof aboutMeta>[0]);
    expect(about.alternates?.canonical).toBe(`${SITE}/about`);
  });

  it("plant pages carry hreflang and share their photo's 1200x630 -og.jpg crop", async () => {
    const images = [{ url: "/img/products/rose-960.webp", alt: "Rose" }];
    __setStoreForTests({ getProduct: async () => makeProduct({ slug: "rose", images }) } as unknown as DataStore);
    const m = await plantMeta({ params: Promise.resolve({ lang: "en", slug: "rose" }) } as Parameters<typeof plantMeta>[0]);
    expect(m.alternates?.languages).toHaveProperty("ne", `${SITE}/ne/plants/rose`);
    const og = (m.openGraph as { images?: { url: string; width: number; height: number }[] } | null)?.images;
    expect(og?.[0]).toMatchObject({ url: "/img/products/rose-og.jpg", width: 1200, height: 630 });
  });
});

describe("sitemap and robots", () => {
  it("lists the pages, categories and every product in both languages with alternates", async () => {
    const products = [makeProduct({ slug: "rose" }), makeProduct({ id: "p2", slug: "kiwi" })];
    __setStoreForTests({ listProducts: async () => products } as unknown as DataStore);
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    for (const path of ["", "/shop", "/about", "/contact", "/credits", "/plants/rose", "/plants/kiwi", ...CATEGORIES.map((c) => `/shop/${c}`)]) {
      expect(urls).toContain(`${SITE}${path}`);
      expect(urls).toContain(`${SITE}/ne${path}`);
    }
    expect(entries).toHaveLength((1 + 1 + CATEGORIES.length + 3 + products.length) * 2);
    const rose = entries.find((e) => e.url === `${SITE}/plants/rose`)!;
    expect(rose.alternates?.languages).toMatchObject({ en: `${SITE}/plants/rose`, ne: `${SITE}/ne/plants/rose`, "x-default": `${SITE}/plants/rose` });
  });

  it("robots allows everything but /admin and /api and names the sitemap", () => {
    const r = robots();
    expect(r.sitemap).toBe(`${SITE}/sitemap.xml`);
    expect(JSON.stringify(r.rules)).toContain("/admin");
    expect(JSON.stringify(r.rules)).toContain("/api");
  });
});
