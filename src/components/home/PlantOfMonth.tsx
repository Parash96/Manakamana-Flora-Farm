import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { formatNpr } from "@/lib/money";
import { blurFor } from "@/shop/cardProduct";
import { Reveal } from "@/motion/Reveal";
import { ArrowRight } from "@/components/icons";

/** Lowest in-stock option price, or null when nothing can be bought right now. */
export function fromPrice(p: Pick<Product, "options" | "inStock">): number | null {
  if (!p.inStock) return null;
  const prices = p.options.filter((o) => o.inStock).map((o) => o.price);
  return prices.length ? Math.min(...prices) : null;
}

/** Plant of the Month banner (set in admin). The page omits it when no plant is chosen. */
export function PlantOfMonth({ product, lang }: { product: Product; lang: Lang }) {
  const image = product.images[0];
  const src = image?.url.replace(/-(480|960)\.webp$/, "-1600.webp");
  const blur = blurFor(image?.url);
  const href = localePath(lang, `/plants/${product.slug}`);
  const primary = lang === "ne" ? product.localName : product.name;
  const secondary = lang === "ne" ? product.name : product.localName;
  const price = fromPrice(product);

  return (
    <Reveal as="section" className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <div aria-labelledby="potm-title" role="region" className="grid items-center gap-10 md:grid-cols-12 md:gap-14">
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          className="group relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-[#1b2a20] md:col-span-6 md:aspect-[4/5] lg:aspect-[6/5] lg:col-span-7"
        >
          {image && src ? (
            <Image
              src={src}
              alt=""
              fill
              sizes="(min-width: 1024px) 55vw, (min-width: 768px) 50vw, 100vw"
              placeholder={blur ? "blur" : "empty"}
              blurDataURL={blur}
              className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)] group-hover:scale-[1.03]"
            />
          ) : null}
        </Link>
        <div className="md:col-span-6 lg:col-span-5">
          <h2 id="potm-title" className="tracking-ne-safe text-sm font-medium tracking-[0.14em] text-leaf uppercase">
            {t("home.potm", lang)}
          </h2>
          <h3 data-reveal-heading className="mt-5 font-heading text-[clamp(2.6rem,5.4vw,4.75rem)] leading-[1] tracking-[-0.015em] text-cream">
            <span lang={lang === "ne" ? "ne" : "en"}>{primary}</span>
          </h3>
          <p lang={lang === "ne" ? "en" : "ne"} className="mt-3 text-xl text-cream/80">
            {secondary}
            <span className="text-cream/60"> · </span>
            <i className="text-cream/70">{product.scientificName}</i>
          </p>
          <p className="mt-7 max-w-md text-lg leading-relaxed text-cream/85">{product.shortDescription}</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              href={href}
              className="group inline-flex min-h-13 items-center gap-3 rounded-full bg-cream px-7 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-white active:scale-[0.97]"
            >
              {t("home.potmCta", lang)}
              <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>
            {price !== null ? (
              <span className="text-lg text-cream/85 tabular-nums">{t("home.from", lang, { price: formatNpr(price, lang) })}</span>
            ) : null}
          </div>
        </div>
      </div>
    </Reveal>
  );
}
