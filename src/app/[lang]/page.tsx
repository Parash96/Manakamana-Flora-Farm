import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { pageMetadata } from "@/seo/metadata";
import { Hero } from "@/hero/Hero";
import { CategoryRing } from "@/components/home/CategoryRing";
import { categoryCards } from "@/components/home/categoryCards";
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
 * Home, top to bottom: hero ("Grow Something Beautiful") → category ring ("What are you looking
 * for?", the five categories turning on scroll) → featured plants → Plant of the Month →
 * seasonal offer → why us → testimonials (hidden until real) → Visit us with the contact details
 * and the lazy map, last.
 */
export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();

  const store = getStore();
  const [products, settings] = await Promise.all([store.listProducts(), store.getSettings()]);
  const featured = products.filter((p) => p.featured);
  const plantOfMonth = products.find((p) => p.plantOfTheMonth);

  return (
    <>
      <Hero lang={lang} />
      <CategoryRing
        cards={categoryCards(lang)}
        heading={t("home.ringTitle", lang)}
        lead={t("home.categoriesLead", lang)}
        listLabel={t("home.ringList", lang)}
      />
      <Featured products={featured} lang={lang} />
      {plantOfMonth ? <PlantOfMonth product={plantOfMonth} lang={lang} /> : null}
      <SeasonalOffer offer={settings.offer} lang={lang} />
      <WhyUs lang={lang} />
      <Testimonials items={settings.testimonials} lang={lang} />
      <VisitUs settings={settings} lang={lang} />
    </>
  );
}
