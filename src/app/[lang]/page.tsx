import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { CATEGORIES, type Category, type Product } from "@/data/types";
import { isLang, localePath } from "@/i18n/paths";
import { t, type DictKey } from "@/i18n/t";
import { pageMetadata } from "@/seo/metadata";
import { blurFor } from "@/shop/cardProduct";
import { Hero } from "@/hero/Hero";
import { CategoryTiles, type CategoryTile } from "@/components/home/CategoryTiles";
import { PlantOfMonth } from "@/components/home/PlantOfMonth";
import { Featured } from "@/components/home/Featured";
import { SeasonalOffer } from "@/components/home/SeasonalOffer";
import { WhyUs } from "@/components/home/WhyUs";
import { Testimonials } from "@/components/home/Testimonials";
import { VisitUs } from "@/components/home/VisitUs";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return pageMetadata({ lang: l, path: "/", title: t("home.metaTitle", l), description: t("seo.homeDesc", l) });
}

/**
 * Preferred tile photo per category — chosen so the tiles don't repeat a photo used by the
 * featured grid or the Plant of the Month. Falls back to the first product with a photo.
 */
const TILE_PHOTO: Record<Category, string> = {
  perennials: "hibiscus",
  seasonal: "zinnia",
  indoor: "calathea",
  fruit: "kiwi",
  supplies: "potting-mix",
};

function tileImage(products: Product[], category: Category): CategoryTile["image"] {
  const inCat = products.filter((p) => p.category === category && p.images[0]);
  const pick =
    inCat.find((p) => p.slug === TILE_PHOTO[category]) ??
    inCat.find((p) => !p.featured && !p.plantOfTheMonth) ??
    inCat[0];
  const url = pick?.images[0]?.url;
  if (!url) return undefined;
  const blur = blurFor(url);
  return { url, ...(blur ? { blur } : {}) };
}

/** Home: hero → categories → Plant of the Month → featured → offer → why us → testimonials → visit us. */
export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();

  const store = getStore();
  const [products, settings] = await Promise.all([store.listProducts(), store.getSettings()]);
  const featured = products.filter((p) => p.featured);
  const plantOfMonth = products.find((p) => p.plantOfTheMonth);

  const tiles: CategoryTile[] = CATEGORIES.map((c) => ({
    category: c,
    href: localePath(lang, `/shop/${c}`),
    label: t(`cat.${c}` as DictKey, lang),
    line: t(`home.catLine.${c}` as DictKey, lang),
    image: tileImage(products, c),
  }));

  return (
    <>
      <Hero lang={lang} />
      <CategoryTiles tiles={tiles} heading={t("home.categories", lang)} lead={t("home.categoriesLead", lang)} />
      {plantOfMonth ? <PlantOfMonth product={plantOfMonth} lang={lang} /> : null}
      <Featured products={featured} lang={lang} />
      <SeasonalOffer offer={settings.offer} lang={lang} />
      <WhyUs lang={lang} />
      <Testimonials items={settings.testimonials} lang={lang} />
      <VisitUs settings={settings} lang={lang} />
    </>
  );
}
