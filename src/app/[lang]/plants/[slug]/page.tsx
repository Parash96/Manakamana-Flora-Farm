import { plantInStock } from "@/data/stock";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { LANGS, isLang, localePath } from "@/i18n/paths";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { pageMetadata, absoluteUrl } from "@/seo/metadata";
import { ogUrlFor } from "@/lib/ogImage";
import { JsonLd } from "@/seo/JsonLdScript";
import { breadcrumbJsonLd, productJsonLd } from "@/seo/jsonld";
import { blurFor } from "@/shop/cardProduct";
import { Gallery } from "@/components/Gallery";
import { ProductBuy } from "@/components/ProductBuy";
import { CareInfo } from "@/components/CareInfo";
import { RelatedPlants } from "@/components/RelatedPlants";

// Plants added in admin after the build render on demand (no dynamicParams = false).
export async function generateStaticParams() {
  const products = await getStore().listProducts();
  return LANGS.flatMap((lang) => products.map((p) => ({ lang, slug: p.slug })));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/plants/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const l: Lang = isLang(lang) ? lang : "en";
  const p = await getStore().getProduct(slug);
  if (!p) return {};
  const og = p.images[0] && ogUrlFor(p.images[0].url);
  return pageMetadata({
    lang: l,
    path: `/plants/${p.slug}`,
    title: t("product.metaTitle", l, { name: p.name, local: p.localName }),
    description: t("seo.productDesc", l, { name: p.name, local: p.localName, short: p.shortDescription }).trim(),
    absoluteTitle: true,
    ...(og ? { ogImage: { url: og, alt: p.name } } : {}),
  });
}

export default async function PlantPage({ params }: PageProps<"/[lang]/plants/[slug]">) {
  const { lang, slug } = await params;
  if (!isLang(lang)) notFound();
  const store = getStore();
  const product = await store.getProduct(slug);
  if (!product) notFound();
  const all = await store.listProducts({ category: product.category });

  const ne = lang === "ne";
  const primary = ne ? product.localName : product.name;
  const secondary = ne ? product.name : product.localName;
  const catLabel = t(`cat.${product.category}` as DictKey, lang);

  return (
    <>
      <JsonLd data={productJsonLd(product, lang)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: t("nav.home", lang), url: absoluteUrl(lang, "/") },
          { name: catLabel, url: absoluteUrl(lang, `/shop/${product.category}`) },
          { name: primary, url: absoluteUrl(lang, `/plants/${product.slug}`) },
        ])}
      />
      <div className="mx-auto max-w-[90rem] px-5 pt-8 pb-20 md:px-8 md:pt-10 md:pb-28">
        <nav aria-label={t("product.breadcrumb", lang)} className="mb-6 md:mb-8">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-cream/65">
            <li>
              <Link href={localePath(lang, "/")} className="relative inline-flex min-h-8 items-center after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] hover:text-leaf">
                {t("nav.home", lang)}
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <Link href={localePath(lang, `/shop/${product.category}`)} className="relative inline-flex min-h-8 items-center after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] hover:text-leaf">
                {catLabel}
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="text-cream">
              {primary}
            </li>
          </ol>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14 xl:gap-20">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Gallery images={product.images} name={product.name} lang={lang} blur={blurFor(product.images[0]?.url)} />
          </div>

          <div className="flex flex-col gap-8">
            <header>
              <h1 className="font-heading text-[clamp(2.4rem,5vw,4rem)] leading-[1.04] tracking-[-0.015em] text-cream">
                <span lang={ne ? "ne" : "en"}>{primary}</span>
              </h1>
              <p lang={ne ? "en" : "ne"} className="mt-2 text-xl text-cream/80">
                {secondary}
              </p>
              {product.scientificName ? <p className="mt-1 text-cream/60 italic">{product.scientificName}</p> : null}
            </header>

            <ProductBuy product={{ ...product, inStock: plantInStock(product) }} lang={lang} />

            {product.description ? (
              <section aria-labelledby="about-title">
                <h2 id="about-title" className="mb-3 font-heading text-2xl text-cream">
                  {t("product.about", lang)}
                </h2>
                <p className="max-w-prose leading-relaxed text-cream/80">{product.description}</p>
              </section>
            ) : null}

            <CareInfo care={product.care} lang={lang} />
          </div>
        </div>
      </div>

      <RelatedPlants products={all} current={product} lang={lang} />
    </>
  );
}
