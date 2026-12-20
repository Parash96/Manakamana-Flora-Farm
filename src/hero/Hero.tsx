import Link from "next/link";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { Magnetic } from "@/motion/Magnetic";
import { HeroOrchid } from "./HeroOrchid";

/**
 * Home hero. The headline, subtext and CTAs paint from the server HTML, with a poster of the orchid
 * (a 4:5 soft-edged box beside the headline below xl, to the right of the copy from xl up). HeroOrchid
 * layers the turning video over its poster after load + idle, only where it is allowed and displayed.
 */
export function Hero({ lang }: { lang: Lang }) {
  return (
    <section
      aria-labelledby="hero-title"
      data-ambient-cover
      className="relative isolate flex h-[calc(100svh-4rem)] min-h-[36rem] overflow-hidden md:h-[calc(100svh-4.75rem)] md:max-h-[68rem]"
    >
      {/* Wide screens (xl+): the orchid stands to the right of the copy, a soft-edged 4:5 box. The mask and glow live on this wrapper, never on the <video> (Safari composites masked video badly). */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20 mx-auto flex w-full max-w-[90rem] items-center justify-end px-8 max-xl:hidden">
        <div className="relative aspect-[4/5] h-[82%]">
          <div className="absolute -inset-10 bg-[radial-gradient(closest-side,rgb(47_107_60/0.45),transparent)]" />
          <div className="relative h-full w-full [mask-image:radial-gradient(closest-side,#000_70%,transparent)]">
            <HeroOrchid size="1200" />
          </div>
        </div>
      </div>
      {/* Bottom fade only: the section meets the page colour without a hard edge. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 hidden md:block md:bg-[linear-gradient(to_top,#0f1a14_0%,transparent_22%)]"
      />

      <div className="mx-auto flex w-full max-w-[90rem] flex-col justify-center px-5 pb-8 md:px-8 md:pb-0">
        <div className="mff-hero-rise max-w-[40rem]">
          <p className="tracking-ne-safe mb-4 text-xs font-medium tracking-[0.12em] text-leaf uppercase sm:text-sm md:mb-5 md:tracking-[0.14em]">{t("home.heroEyebrow", lang)}</p>
          <div className="flex items-center gap-3 xl:block">
            <h1
              id="hero-title"
              className="min-w-0 flex-1 font-heading text-[clamp(2rem,9.5vw,2.75rem)] leading-[0.98] font-medium tracking-[-0.02em] text-cream md:text-[clamp(3rem,7.4vw,7rem)]"
            >
              {t("common.heroTitle", lang)}
            </h1>
            {/* Phones and tablets: the plant sits beside the headline in a soft-edged 4:5 box. */}
            <div className="relative aspect-[4/5] shrink-0 basis-[42%] md:basis-[40%] xl:hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-5 bg-[radial-gradient(closest-side,rgb(47_107_60/0.45),transparent)]"
              />
              <div className="relative h-full w-full [mask-image:radial-gradient(closest-side,#000_70%,transparent)]">
                <HeroOrchid size="600" />
              </div>
            </div>
          </div>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-cream/85 md:text-xl">{t("common.heroSub", lang)}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Magnetic className="block sm:inline-block">
              <Link
                href={localePath(lang, "/shop")}
                className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-terracotta px-8 text-[1.05rem] font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.97] sm:w-auto"
              >
                {t("common.shopPlants", lang)}
              </Link>
            </Magnetic>
            <Link
              href={localePath(lang, "/contact")}
              className="inline-flex min-h-13 w-full items-center justify-center rounded-full border border-cream/30 px-8 text-[1.05rem] text-cream backdrop-blur-sm transition-[color,border-color,transform] duration-200 hover:border-leaf hover:text-leaf active:scale-[0.97] sm:w-auto"
            >
              {t("common.visitNursery", lang)}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
