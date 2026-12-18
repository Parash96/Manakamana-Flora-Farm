import Image from "next/image";
import Link from "next/link";
import { plantInStock } from "@/data/stock";
import type { Product } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { formatNpr } from "@/lib/money";
import { blurFor } from "@/shop/cardProduct";
import { Reveal } from "@/motion/Reveal";
import { ArrowRight } from "@/components/icons";
import { NextPlantCountdown, PlantOfDayStage } from "./PlantOfDayFx";

/** Lowest in-stock option price, or null when nothing can be bought right now. */
export function fromPrice(p: Pick<Product, "options" | "inStock"> & { stockQty?: number | null }): number | null {
  if (!plantInStock(p)) return null;
  const prices = p.options.filter((o) => o.inStock).map((o) => o.price);
  return prices.length ? Math.min(...prices) : null;
}

/**
 * Plant of the Day (home). The page picks it (pickPlantOfDay: the owner's pin, else a daily pick
 * that changes at Nepal midnight). Made to stand out: a slowly turning glow round the photo, a
 * burst of petals the first time it comes into view, a pointer-following tilt on the photo, a
 * shimmering badge and a live countdown to the next plant (`until`; null for a pinned plant,
 * which stays until the owner unpins it). Reduced motion keeps the glow frame
 * and badge, still.
 */
export function PlantOfDay({ product, lang, until }: { product: Product; lang: Lang; until: string | null }) {
  const image = product.images[0];
  const src = image?.url.replace(/-(480|960)\.webp$/, "-1600.webp");
  const blur = blurFor(image?.url);
  const href = localePath(lang, `/plants/${product.slug}`);
  const primary = lang === "ne" ? product.localName : product.name;
  const secondary = lang === "ne" ? product.name : product.localName;
  const price = fromPrice(product);

  return (
    <Reveal as="section" className="mff-potd relative mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <div aria-labelledby="potd-title" role="region" className="grid items-center gap-10 md:grid-cols-12 md:gap-14">
        <PlantOfDayStage className="md:col-span-6 lg:col-span-7">
          <Link
            href={href}
            tabIndex={-1}
            aria-hidden="true"
            className="mff-potd-photo group relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-[#1b2a20] lg:aspect-[6/5]"
          >
            {image && src ? (
              <Image
                src={src}
                alt=""
                fill
                sizes="(min-width: 1024px) 55vw, (min-width: 768px) 50vw, 100vw"
                placeholder={blur ? "blur" : "empty"}
                blurDataURL={blur}
                className="mff-potd-img object-cover"
              />
            ) : null}
          </Link>
        </PlantOfDayStage>
        <div className="md:col-span-6 lg:col-span-5">
          <h2 id="potd-title" className="mff-potd-badge tracking-ne-safe inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold tracking-[0.12em] uppercase">
            <span aria-hidden="true" className="mff-potd-spark" />
            {t("home.potd", lang)}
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
          {until ? <NextPlantCountdown until={until} lang={lang} /> : null}
        </div>
      </div>
    </Reveal>
  );
}
