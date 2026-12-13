import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { CATEGORIES, type Category, type Subcategory } from "@/data/types";
import { LANGS, isLang, localePath } from "@/i18n/paths";
import { t, type DictKey } from "@/i18n/t";
import { pageMetadata, absoluteUrl } from "@/seo/metadata";
import { JsonLd } from "@/seo/JsonLdScript";
import { breadcrumbJsonLd } from "@/seo/jsonld";
import { filterSort } from "@/shop/query";
import { CategoryTabs } from "@/components/CategoryTabs";
import { ProductGrid } from "@/components/ProductGrid";
import { Reveal } from "@/motion/Reveal";
import Link from "next/link";

export function generateStaticParams() {
  return LANGS.flatMap((lang) => CATEGORIES.map((category) => ({ lang, category })));
}

const asCategory = (c: string): Category | undefined => CATEGORIES.find((x) => x === c);

export async function generateMetadata({ params }: PageProps<"/[lang]/shop/[category]">): Promise<Metadata> {
  const { lang, category } = await params;
  const l = isLang(lang) ? lang : "en";
  const c = asCategory(category);
  if (!c) return {};
  return pageMetadata({
    lang: l,
    path: `/shop/${c}`,
    title: t(`seo.catTitle.${c}` as DictKey, l),
    description: t(`cat.intro.${c}` as DictKey, l),
  });
}

/** /shop/<category> — localised heading and intro; seasonal also has Winter / Summer tabs. */
export default async function CategoryPage({ params, searchParams }: PageProps<"/[lang]/shop/[category]">) {
  const { lang, category: slug } = await params;
  const category = asCategory(slug);
  if (!isLang(lang) || !category) notFound();
  const sp = await searchParams;
  const rawSub = Array.isArray(sp.sub) ? sp.sub[0] : sp.sub;
  const sub: Subcategory | null = category === "seasonal" && (rawSub === "winter" || rawSub === "summer") ? rawSub : null;

  const all = await getStore().listProducts({ category });
  const products = filterSort(all, { category, sub: sub ?? undefined });

  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: t("nav.home", lang), url: absoluteUrl(lang, "/") },
          { name: t("nav.shop", lang), url: absoluteUrl(lang, "/shop") },
          { name: t(`cat.${category}` as DictKey, lang), url: absoluteUrl(lang, `/shop/${category}`) },
        ])}
      />
      <Reveal className="mb-8 max-w-3xl md:mb-10">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">
          {t(`cat.${category}` as DictKey, lang)}
        </h1>
        <p className="mt-4 text-lg text-cream/75">{t(`cat.intro.${category}` as DictKey, lang)}</p>
      </Reveal>

      {category === "seasonal" ? (
        <div className="mb-8">
          <CategoryTabs lang={lang} category={category} active={sub} />
        </div>
      ) : null}

      <p role="status" aria-live="polite" className="mb-5 text-cream/70">
        {products.length === 1 ? t("shop.countOne", lang) : t("shop.count", lang, { n: products.length })}
      </p>

      {products.length > 0 ? (
        <ProductGrid products={products} lang={lang} />
      ) : (
        <div className="flex flex-col items-center gap-5 rounded-[1.5rem] border border-cream/15 px-6 py-16 text-center">
          <p className="max-w-md text-lg text-cream/80">{t("shop.empty", lang)}</p>
          <Link href={localePath(lang, "/shop")} className="mff-underline relative text-leaf">
            {t("notFound.cta", lang)}
          </Link>
        </div>
      )}
    </div>
  );
}
