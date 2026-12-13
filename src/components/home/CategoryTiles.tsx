"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { loadGsap } from "@/motion/gsap";
import { reducedMotion } from "@/motion/prefs";
import { ArrowRight, LeafPlaceholder } from "@/components/icons";

export type CategoryTile = {
  category: string;
  href: string;
  label: string;
  line: string;
  image?: { url: string; blur?: string };
};

/** Layout: two wide tiles over three on desktop; a wide lead tile over a 2×2 grid on phones. */
const SPAN = [
  "col-span-2 md:col-span-3 aspect-[16/10] md:aspect-auto md:h-[26rem] xl:h-[29rem]",
  "col-span-1 md:col-span-3 aspect-[4/5] md:aspect-auto md:h-[26rem] xl:h-[29rem]",
  "col-span-1 md:col-span-2 aspect-[4/5] md:aspect-auto md:h-[21rem] xl:h-[23rem]",
  "col-span-1 md:col-span-2 aspect-[4/5] md:aspect-auto md:h-[21rem] xl:h-[23rem]",
  "col-span-1 md:col-span-2 aspect-[4/5] md:aspect-auto md:h-[21rem] xl:h-[23rem]",
];
const SIZES = ["(min-width: 768px) 50vw, 100vw", "(min-width: 768px) 50vw, 50vw", "(min-width: 768px) 33vw, 50vw"];

/**
 * Five large category tiles. Each is one link (photo, label, short line). Scroll motion: a tile
 * scales up from 0.94 as it enters while the photo inside counter-scales and drifts (parallax
 * within the frame). Fine to skip: under reduced motion or without JS the tiles simply sit still.
 */
export function CategoryTiles({ tiles, heading, lead, id = "categories" }: { tiles: CategoryTile[]; heading: string; lead: string; id?: string }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let ctx: { revert(): void } | null = null;
    let cancelled = false;
    void loadGsap().then(({ gsap }) => {
      if (cancelled) return;
      ctx = gsap.context(() => {
        el.querySelectorAll<HTMLElement>("[data-tile]").forEach((tile) => {
          const img = tile.querySelector<HTMLElement>("[data-tile-img]");
          gsap.fromTo(
            tile,
            { scale: 0.94 },
            { scale: 1, ease: "none", scrollTrigger: { trigger: tile, start: "top bottom", end: "top 55%", scrub: 0.6 } },
          );
          if (img) {
            gsap.fromTo(
              img,
              { scale: 1.16, yPercent: -5 },
              { scale: 1.04, yPercent: 5, ease: "none", scrollTrigger: { trigger: tile, start: "top bottom", end: "bottom top", scrub: 0.6 } },
            );
          }
        });
      }, el);
    });
    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, []);

  return (
    <section ref={ref} aria-labelledby={`${id}-title`} className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <div className="mb-10 flex flex-col gap-4 md:mb-14 md:flex-row md:items-end md:justify-between">
        <h2 id={`${id}-title`} className="font-heading text-[clamp(2.4rem,5vw,4.25rem)] leading-[1.02] tracking-[-0.015em] text-cream">
          {heading}
        </h2>
        <p className="max-w-md text-base leading-relaxed text-cream/75 md:text-lg">{lead}</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-6 md:gap-5">
        {tiles.map((tile, i) => (
          <li key={tile.category} className={SPAN[i] ?? SPAN[4]}>
            <Link
              href={tile.href}
              data-tile
              className="group relative block h-full overflow-hidden rounded-[1.25rem] bg-[#1b2a20] will-change-transform"
            >
              <div data-tile-img className="absolute inset-0 will-change-transform">
                {tile.image ? (
                  <Image
                    src={tile.image.url}
                    alt=""
                    fill
                    sizes={SIZES[Math.min(i, 2)]}
                    placeholder={tile.image.blur ? "blur" : "empty"}
                    blurDataURL={tile.image.blur}
                    className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)] group-hover:scale-[1.03]"
                  />
                ) : (
                  <LeafPlaceholder className="absolute inset-0 m-auto h-16 w-16 text-cream/20" />
                )}
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[linear-gradient(to_top,rgb(10_18_13/0.92)_0%,rgb(10_18_13/0.55)_38%,transparent_70%)]"
              />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-6 md:p-7">
                <div className="min-w-0">
                  <h3 className="font-heading text-[1.35rem] leading-tight text-cream sm:text-[1.7rem] md:text-[2rem]">{tile.label}</h3>
                  <p className="mt-1.5 hidden max-w-[28rem] text-[0.95rem] leading-snug text-cream/80 sm:block">{tile.line}</p>
                </div>
                <span className="hidden h-12 w-12 shrink-0 place-items-center rounded-full border border-cream/30 text-cream transition-[background-color,border-color,color,transform] duration-300 group-hover:border-leaf group-hover:bg-leaf group-hover:text-base sm:grid">
                  <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
