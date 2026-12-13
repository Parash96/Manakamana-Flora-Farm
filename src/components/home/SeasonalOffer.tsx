import Link from "next/link";
import type { Settings } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { Reveal } from "@/motion/Reveal";
import { ArrowRight } from "@/components/icons";

/** The owner's seasonal offer text, set in admin. Hidden when switched off or left blank. */
export function SeasonalOffer({ offer, lang }: { offer: Settings["offer"]; lang: Lang }) {
  const text = (offer.text[lang] || offer.text.en).trim();
  if (!offer.enabled || !text) return null;
  return (
    <section aria-labelledby="offer-title" className="mx-auto max-w-[90rem] px-5 py-12 md:px-8 md:py-16">
      <Reveal className="relative overflow-hidden rounded-[1.5rem] bg-terracotta px-6 py-12 text-base sm:px-10 md:px-16 md:py-20">
        <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -right-10 -bottom-16 h-80 w-80 text-base/10 md:h-[26rem] md:w-[26rem]">
          <path fill="currentColor" d="M100 10c40 30 62 70 56 110-5 34-30 58-56 70-26-12-51-36-56-70-6-40 16-80 56-110Z" />
          <path fill="none" stroke="#c9734a" strokeWidth="3" d="M100 30v160" />
        </svg>
        <div className="relative max-w-3xl">
          <h2 id="offer-title" className="tracking-ne-safe text-sm font-semibold tracking-[0.14em] uppercase">
            {t("home.offer", lang)}
          </h2>
          <p data-reveal-heading className="mt-5 font-heading text-[clamp(1.9rem,4vw,3.4rem)] leading-[1.08] tracking-[-0.01em]">
            {text}
          </p>
          <Link
            href={localePath(lang, "/shop/seasonal")}
            className="group mt-9 inline-flex min-h-13 items-center gap-3 rounded-full bg-base px-7 font-semibold text-cream transition-[transform,background-color] duration-200 hover:bg-[#1b2a20] active:scale-[0.97]"
          >
            {t("home.offerCta", lang)}
            <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
