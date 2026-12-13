import Link from "next/link";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { Magnetic } from "@/motion/Magnetic";
import { HeroStage } from "./HeroStage";

/**
 * Home hero. Everything a visitor needs paints from the server HTML: the headline, subtext, CTAs
 * and a still of the 3D scene (portrait crop on phones), which is also the LCP-safe fallback for
 * every device the scene is not allowed on. The live canvas (HeroStage) mounts after load + idle
 * and fades in over the still.
 */
export function Hero({ lang }: { lang: Lang }) {
  return (
    <section
      aria-labelledby="hero-title"
      data-ambient-cover
      className="relative isolate flex h-[calc(100svh-4rem)] min-h-[36rem] overflow-hidden md:h-[calc(100svh-4.75rem)] md:max-h-[68rem]"
    >
      <picture data-hero-still className="absolute inset-0 -z-30">
        <source media="(max-width: 767px)" srcSet="/hero/hero-still-960.webp" type="image/webp" width={960} height={1200} />
        <img
          src="/hero/hero-still-1920.webp"
          alt=""
          width={1920}
          height={1080}
          fetchPriority="high"
          className="h-full w-full object-cover object-top md:object-center"
        />
      </picture>
      <HeroStage className="absolute inset-0 -z-20" />
      {/* Scrim: keeps the copy at AA contrast over the scene (bottom-up on phones, left-to-right wide). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_top,#0f1a14_0%,rgb(15_26_20/0.9)_32%,rgb(15_26_20/0.15)_62%,transparent_80%)] md:bg-[linear-gradient(to_right,rgb(15_26_20/0.92)_0%,rgb(15_26_20/0.7)_34%,transparent_62%),linear-gradient(to_top,#0f1a14_0%,transparent_22%)]"
      />

      <div className="mx-auto flex w-full max-w-[90rem] flex-col justify-end px-5 pb-12 md:justify-center md:px-8 md:pb-0">
        <div className="mff-hero-rise max-w-[40rem]">
          <p className="tracking-ne-safe mb-4 text-xs font-medium tracking-[0.12em] text-leaf uppercase sm:text-sm md:mb-5 md:tracking-[0.14em]">{t("home.heroEyebrow", lang)}</p>
          <h1 id="hero-title" className="font-heading text-[clamp(3rem,7.4vw,7rem)] leading-[0.98] font-medium tracking-[-0.02em] text-cream">
            {t("common.heroTitle", lang)}
          </h1>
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
