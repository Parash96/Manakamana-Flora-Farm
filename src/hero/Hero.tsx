import Link from "next/link";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { Magnetic } from "@/motion/Magnetic";
import { HeroStage } from "./HeroStage";

/** 1x1 transparent GIF: a `<source>` that makes the browser skip the real image on the other breakpoint. */
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";

/**
 * Home hero. Everything a visitor needs paints from the server HTML: the headline, subtext, CTAs
 * and a still of the 3D scene (a 4:5 box beside the headline on phones, full-bleed on wide screens), which is also the LCP-safe fallback for
 * every device the scene is not allowed on. The live canvas (HeroStage) is wide screens, or the phone box on capable phones: it mounts after load + idle
 * and fades in over the still.
 */
export function Hero({ lang }: { lang: Lang }) {
  return (
    <section
      aria-labelledby="hero-title"
      data-ambient-cover
      className="relative isolate flex h-[calc(100svh-4rem)] min-h-[36rem] overflow-hidden max-md:bg-base md:h-[calc(100svh-4.75rem)] md:max-h-[68rem]"
    >
      {/* Wide screens: the full-bleed still. Its phone <source> is a 1x1 pixel so phones fetch only the box still below. */}
      <picture data-hero-still className="absolute inset-0 -z-30 max-md:hidden">
        <source media="(max-width: 767px)" srcSet={PIXEL} />
        <img
          src="/hero/hero-still-1920.webp"
          alt=""
          width={1920}
          height={1080}
          fetchPriority="high"
          className="h-full w-full object-cover object-top md:object-center"
        />
      </picture>
      <HeroStage className="absolute inset-0 -z-20 max-md:hidden" />
      {/* Scrim (wide screens only): keeps the copy at AA contrast over the scene, left-to-right. Phones sit on the solid base colour. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 hidden md:block md:bg-[linear-gradient(to_right,rgb(15_26_20/0.92)_0%,rgb(15_26_20/0.7)_34%,transparent_62%),linear-gradient(to_top,#0f1a14_0%,transparent_22%)]"
      />

      <div className="mx-auto flex w-full max-w-[90rem] flex-col justify-center px-5 pb-8 md:px-8 md:pb-0">
        <div className="mff-hero-rise max-w-[40rem]">
          <p className="tracking-ne-safe mb-4 text-xs font-medium tracking-[0.12em] text-leaf uppercase sm:text-sm md:mb-5 md:tracking-[0.14em]">{t("home.heroEyebrow", lang)}</p>
          <div className="flex items-center gap-3 md:block">
            <h1
              id="hero-title"
              className="min-w-0 flex-1 font-heading text-[clamp(2rem,9.5vw,2.75rem)] leading-[0.98] font-medium tracking-[-0.02em] text-cream md:text-[clamp(3rem,7.4vw,7rem)]"
            >
              {t("common.heroTitle", lang)}
            </h1>
            {/* Phones: the plant sits beside the headline (the server-rendered still; capable phones swap in the live scene via data-hero-box). */}
            <div className="relative aspect-[4/5] shrink-0 basis-[42%] md:hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-5 bg-[radial-gradient(closest-side,rgb(47_107_60/0.45),transparent)]"
              />
              <picture className="relative block h-full w-full">
                <source media="(min-width: 768px)" srcSet={PIXEL} />
                <img src="/hero/hero-still-box.webp" alt="" width={600} height={750} fetchPriority="high" className="h-full w-full object-cover [mask-image:radial-gradient(closest-side,#000_70%,transparent)]" />
              </picture>
              {/* Capable phones: HeroStage portals the live scene in here, over the still, with the same soft edge. */}
              <div data-hero-box className="absolute inset-0 overflow-hidden [mask-image:radial-gradient(closest-side,#000_70%,transparent)]" />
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
