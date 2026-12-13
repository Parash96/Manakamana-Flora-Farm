import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { CATEGORIES } from "@/data/types";
import { isLang, localePath } from "@/i18n/paths";
import { t, type DictKey } from "@/i18n/t";
import { blurFor } from "@/shop/cardProduct";
import { pageMetadata } from "@/seo/metadata";
import { Reveal } from "@/motion/Reveal";
import { ArrowRight } from "@/components/icons";

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return pageMetadata({ lang: l, path: "/about", title: t("about.metaTitle", l), description: t("about.metaDesc", l) });
}

/** Stand-in plant photos for this page (reused product photos; the page says they are not the nursery). */
const PHOTOS = ["hibiscus", "kiwi", "calathea"];

/** /about — the nursery, what it grows, and where to find it. Nothing here claims a history or numbers. */
export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const products = await getStore().listProducts();
  const photos = PHOTOS.map((slug) => products.find((p) => p.slug === slug)).filter((p) => p?.images[0]) as typeof products;
  const photoSizes = "(min-width: 1024px) 40vw, 100vw";

  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <div className="grid gap-10 md:grid-cols-12 md:gap-14">
        <Reveal className="md:col-span-7">
          <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("about.title", lang)}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-cream/80 md:text-xl">{t("about.lead", lang)}</p>
          <p className="mt-6 max-w-2xl text-cream/65">
            {t("about.photoNote", lang)}{" "}
            <Link href={localePath(lang, "/credits")} className="mff-underline relative text-leaf">
              {t("about.photoCredits", lang)}
            </Link>
          </p>
        </Reveal>
        {photos[0] ? (
          <figure className="md:col-span-5">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-[#16241b]">
              <Image
                src={photos[0].images[0].url}
                alt={photos[0].images[0].alt}
                fill
                priority
                sizes={photoSizes}
                placeholder={blurFor(photos[0].images[0].url) ? "blur" : "empty"}
                blurDataURL={blurFor(photos[0].images[0].url)}
                className="object-cover"
              />
            </div>
          </figure>
        ) : null}
      </div>

      <section aria-labelledby="grow-title" className="mt-24 md:mt-32">
        <div className="grid gap-6 md:grid-cols-12 md:gap-14">
          <div className="md:col-span-5">
            <h2 id="grow-title" className="font-heading text-[clamp(2.2rem,4.5vw,3.75rem)] leading-[1.04] tracking-[-0.015em] text-cream">
              {t("about.growTitle", lang)}
            </h2>
            <p className="mt-5 max-w-md text-lg text-cream/75">{t("about.growLead", lang)}</p>
          </div>
          <ul className="md:col-span-7">
            {CATEGORIES.map((c) => (
              <li key={c} className="border-t border-cream/15 first:border-t-0 md:first:border-t">
                <Link
                  href={localePath(lang, `/shop/${c}`)}
                  aria-label={t("about.browse", lang, { name: t(`cat.${c}` as DictKey, lang) })}
                  className="group flex items-center justify-between gap-6 py-6"
                >
                  <span>
                    <span className="block font-heading text-2xl text-cream transition-colors group-hover:text-leaf md:text-3xl">
                      {t(`cat.${c}` as DictKey, lang)}
                    </span>
                    <span className="mt-1 block text-cream/70">{t(`home.catLine.${c}` as DictKey, lang)}</span>
                  </span>
                  <ArrowRight className="h-6 w-6 shrink-0 text-leaf transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="visit-title" className="mt-24 grid gap-10 md:mt-32 md:grid-cols-12 md:gap-14">
        <div className="grid grid-cols-2 gap-3 md:col-span-6 md:gap-5">
          {photos.slice(1).map((p) => (
            <div key={p.id} className="relative aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-[#16241b]">
              <Image
                src={p.images[0].url}
                alt={p.images[0].alt}
                fill
                sizes="(min-width: 768px) 25vw, 50vw"
                placeholder={blurFor(p.images[0].url) ? "blur" : "empty"}
                blurDataURL={blurFor(p.images[0].url)}
                className="object-cover"
              />
            </div>
          ))}
        </div>
        <div className="flex flex-col justify-center md:col-span-6">
          <h2 id="visit-title" className="font-heading text-[clamp(2.2rem,4.5vw,3.75rem)] leading-[1.04] tracking-[-0.015em] text-cream">
            {t("about.visitTitle", lang)}
          </h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-cream/80">{t("about.visitBody", lang)}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={localePath(lang, "/contact")}
              className="inline-flex min-h-13 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a]"
            >
              {t("about.contactCta", lang)}
            </Link>
            <Link
              href={localePath(lang, "/shop")}
              className="inline-flex min-h-13 items-center rounded-full border border-cream/30 px-7 text-cream transition-colors hover:border-leaf hover:text-leaf"
            >
              {t("common.shopPlants", lang)}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
