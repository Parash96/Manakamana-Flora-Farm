import { notFound } from "next/navigation";
import Link from "next/link";
import { getStore } from "@/data/store";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { toCardProduct } from "@/shop/cardProduct";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/motion/Reveal";
import { Magnetic } from "@/motion/Magnetic";

/** Placeholder home so the shell can be seen; the real home page (hero, sections) is Task 8. */
export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const featured = (await getStore().listProducts({ featured: true })).slice(0, 8);

  return (
    <div className="mx-auto max-w-[90rem] px-5 md:px-8">
      <section className="flex min-h-[60dvh] flex-col justify-center gap-6 py-16">
        <h1 className="max-w-4xl font-heading text-5xl leading-[1.02] tracking-tight text-cream md:text-7xl">{t("common.heroTitle", lang)}</h1>
        <p className="max-w-xl text-lg text-cream/80 md:text-xl">{t("common.heroSub", lang)}</p>
        <div className="flex flex-wrap gap-3">
          <Magnetic>
            <Link
              href={localePath(lang, "/shop")}
              className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.98]"
            >
              {t("common.shopPlants", lang)}
            </Link>
          </Magnetic>
          <Link
            href={localePath(lang, "/contact")}
            className="inline-flex min-h-12 items-center rounded-full border border-cream/25 px-7 text-cream transition-colors duration-200 hover:border-leaf hover:text-leaf"
          >
            {t("common.visitNursery", lang)}
          </Link>
        </div>
      </section>
      <Reveal as="section" stagger className="pb-8">
        <h2 className="mb-8 font-heading text-4xl text-cream md:text-5xl">{t("home.featured", lang)}</h2>
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
          {featured.map((p, i) => (
            <li key={p.id} data-reveal-item>
              <ProductCard product={toCardProduct(p)} lang={lang} priority={i < 2} />
            </li>
          ))}
        </ul>
      </Reveal>
    </div>
  );
}
