import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { CATEGORIES } from "@/data/types";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { pageMetadata } from "@/seo/metadata";
import { filterSort, parseSort } from "@/shop/query";
import { ShopControls } from "@/components/ShopControls";
import { ProductGrid } from "@/components/ProductGrid";
import { Reveal } from "@/motion/Reveal";

export async function generateMetadata({ params }: PageProps<"/[lang]/shop">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return pageMetadata({ lang: l, path: "/shop", title: t("seo.shopTitle", l), description: t("shop.lead", l) });
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** /shop — every plant, with search, category, sort and in-stock filters kept in the URL. */
export default async function ShopPage({ params, searchParams }: PageProps<"/[lang]/shop">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const q = (one(sp.q) ?? "").slice(0, 80);
  const cat = one(sp.category);
  const category = CATEGORIES.find((c) => c === cat);
  const sort = parseSort(one(sp.sort));
  const stock = one(sp.stock) === "1";

  const all = await getStore().listProducts();
  const results = filterSort(all, { category, q, sort, inStockOnly: stock });
  const filtered = Boolean(q.trim() || category || sort || stock);

  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <Reveal className="mb-8 max-w-3xl md:mb-10">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("shop.title", lang)}</h1>
        <p className="mt-4 text-lg text-cream/75">{t("shop.lead", lang)}</p>
      </Reveal>

      <ShopControls lang={lang} params={{ q, category: category ?? "", sort: sort ?? "", stock }} />

      <p role="status" aria-live="polite" className="mt-8 mb-5 text-cream/70">
        {results.length === 1 ? t("shop.countOne", lang) : t("shop.count", lang, { n: results.length })}
      </p>

      {results.length > 0 ? (
        <ProductGrid products={results} lang={lang} />
      ) : (
        <div className="flex flex-col items-center gap-5 rounded-[1.5rem] border border-cream/15 px-6 py-16 text-center">
          <p className="max-w-md text-lg text-cream/80">{t("shop.empty", lang)}</p>
          {filtered ? (
            <Link
              href={localePath(lang, "/shop")}
              className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a]"
            >
              {t("shop.clear", lang)}
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
