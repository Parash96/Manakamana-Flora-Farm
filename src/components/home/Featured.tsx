import { AccentLast } from "@/components/Accent";
import Link from "next/link";
import type { Product } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { toCardProduct } from "@/shop/cardProduct";
import { FeaturedGrid } from "./FeaturedGrid";
import { Reveal } from "@/motion/Reveal";
import { ArrowRight } from "@/components/icons";

/** Featured grid: featured plants first, then the rest; 15 at a time with "See more", plus a link to the full shop. */
export function Featured({ products, lang }: { products: Product[]; lang: Lang }) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="featured-title" className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <Reveal stagger>
        <div className="mb-10 flex flex-col gap-5 md:mb-14 md:flex-row md:items-end md:justify-between">
          <h2 id="featured-title" className="display text-display-2 text-cream">
            <AccentLast text={t("home.featured", lang)} lang={lang} />
          </h2>
          <Link
            href={localePath(lang, "/shop")}
            className="group relative inline-flex min-h-12 items-center gap-2 self-start text-lg text-cream transition-colors hover:text-leaf md:self-auto"
          >
            <span className="mff-underline relative py-3">{t("home.featuredAll", lang)}</span>
            <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5" />
          </Link>
        </div>
        <FeaturedGrid products={products.map(toCardProduct)} lang={lang} />
      </Reveal>
    </section>
  );
}
