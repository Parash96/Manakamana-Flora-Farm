import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { pageMetadata } from "@/seo/metadata";
import { Hero } from "@/hero/Hero";
import { CategoryRing } from "@/components/home/CategoryRing";
import { categoryCards } from "@/components/home/categoryCards";
import { PlantOfDay } from "@/components/home/PlantOfDay";
import { pickPlantOfDay } from "@/shop/plantOfDay";
import { nextNepalMidnight } from "@/lib/orderId";
import { featuredOrder } from "@/shop/featuredOrder";
import { ForYou } from "@/components/home/ForYou";
import { Featured } from "@/components/home/Featured";
import { SeasonalOffer } from "@/components/home/SeasonalOffer";
import { WhyUs } from "@/components/home/WhyUs";
import { Testimonials } from "@/components/home/Testimonials";
import { VisitUs } from "@/components/home/VisitUs";

/**
 * Re-render at least every 15 minutes, so the Plant of the Day changes soon after Nepal midnight.
 * Each re-render is one write to Cloudflare KV (free plan: 1,000 a day); 15 minutes keeps the home
 * page at most 192 a day for both languages.
 */
export const revalidate = 900;

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return pageMetadata({ lang: l, path: "/", title: t("home.metaTitle", l), description: t("seo.homeDesc", l) });
}

/**
 * Home, top to bottom: hero ("Grow Something Beautiful") → category ring ("What are you looking
 * for?", the five categories on a gesture-turned ring) → featured plants → Plant of the Day →
 * seasonal offer → why us → testimonials (hidden until real) → Visit us with the contact details
 * and the lazy map, last.
 */
export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();

  const store = getStore();
  const [products, settings] = await Promise.all([store.listProducts(), store.getSettings()]);
  // Featured plants lead; the rest of the shop follows behind "See more".
  const featured = featuredOrder(products);
  const now = new Date();
  const plantOfDay = pickPlantOfDay(products, now);

  return (
    <>
      <Hero lang={lang} />
      <CategoryRing
        cards={categoryCards(lang)}
        heading={t("home.ringTitle", lang)}
        lead={t("home.categoriesLead", lang)}
        listLabel={t("home.ringList", lang)}
      />
      <ForYou lang={lang} />
      <Featured products={featured} lang={lang} />
      {plantOfDay ? <PlantOfDay product={plantOfDay} lang={lang} until={plantOfDay.plantOfTheMonth ? null : nextNepalMidnight(now).toISOString()} /> : null}
      <SeasonalOffer offer={settings.offer} lang={lang} />
      <WhyUs lang={lang} />
      <Testimonials items={settings.testimonials} lang={lang} />
      <VisitUs settings={settings} lang={lang} />
    </>
  );
}
