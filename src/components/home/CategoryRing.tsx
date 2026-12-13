"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { loadGsap } from "@/motion/gsap";
import { getLenis } from "@/motion/lenisRef";
import { ringAllowed } from "@/motion/prefs";
import { setAmbientLevel } from "@/motion/ambientBus";
import { cardPose, ringState, scrollForIndex, settleTarget } from "@/motion/ring";
import { ArrowRight, LeafPlaceholder } from "@/components/icons";

export type RingCard = {
  category: string;
  href: string;
  label: string;
  line: string;
  cta: string;
  /** Background tint of the section while this card is in front. */
  tint: string;
  image?: { url: string; blur?: string; focus?: string };
};

/** Static-grid layout (no JS, reduced motion): two wide tiles over three; 1 + 2×2 on phones. */
const SPAN = [
  "col-span-2 md:col-span-3 aspect-[16/10] md:aspect-auto md:h-[26rem] xl:h-[29rem]",
  "col-span-1 md:col-span-3 aspect-[4/5] md:aspect-auto md:h-[26rem] xl:h-[29rem]",
  "col-span-1 md:col-span-2 aspect-[4/5] md:aspect-auto md:h-[21rem] xl:h-[23rem]",
  "col-span-1 md:col-span-2 aspect-[4/5] md:aspect-auto md:h-[21rem] xl:h-[23rem]",
  "col-span-1 md:col-span-2 aspect-[4/5] md:aspect-auto md:h-[21rem] xl:h-[23rem]",
];

/** Leaf rosette drawn behind the ring (the sculptural centrepiece); it turns with the ring. */
function Rosette() {
  return (
    <svg viewBox="-100 -100 200 200" className="h-full w-full" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 36})`}>
          <path d="M0 -14 C 16 -30, 16 -70, 0 -94 C -16 -70, -16 -30, 0 -14 Z" fill="none" stroke="currentColor" strokeWidth="0.7" />
          <path d="M0 -18 L0 -88" stroke="currentColor" strokeWidth="0.45" />
        </g>
      ))}
      <circle r="9" fill="none" stroke="currentColor" strokeWidth="0.7" />
    </svg>
  );
}

/**
 * Home "What are you looking for?" — the five categories on a ring of cards that turns as you
 * scroll (activetheory-style, with the shop's own photos and palette).
 *
 * - Server HTML is a plain grid of five links (no JS / reduced motion keep it).
 * - With motion allowed it becomes a sticky stage inside a tall track: ScrollTrigger maps scroll
 *   progress to the ring position (ring.ts) and each card gets a 3D transform, opacity and a
 *   dark veil — transforms and opacity only, will-change only while the stage is live.
 * - The side list (desktop) and dots (phone) highlight the front card; clicking one scrolls
 *   (through Lenis) to the point that brings that card to the front. Tabbing to a card does the
 *   same. Screen readers get the five links as a normal list (the jump controls are mouse-only).
 * - While on screen the site-wide petal layer is asked for its richest setting, and the
 *   section's tint follows the front card.
 */
export function CategoryRing({ cards, heading, lead, listLabel, id = "categories" }: { cards: RingCard[]; heading: string; lead: string; listLabel: string; id?: string }) {
  const n = cards.length;
  const [mode, setMode] = useState<"static" | "ring">("static");
  const [active, setActive] = useState(0);
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const cardEls = useRef<(HTMLAnchorElement | null)[]>([]);
  const rosette = useRef<HTMLDivElement>(null);
  const range = useRef({ start: 0, end: 0 });

  useEffect(() => {
    if (ringAllowed() && typeof IntersectionObserver !== "undefined") setMode("ring");
  }, []);

  useEffect(() => {
    if (mode !== "ring") return;
    const root = section.current;
    const trackEl = track.current;
    if (!root || !trackEl) return;
    let cancelled = false;
    let cleanup = () => {};

    void loadGsap().then(({ gsap, ScrollTrigger }) => {
      if (cancelled) return;
      let target = 0;
      let pos = -1;
      let shownActive = -1;

      const render = (p: number) => {
        const mobile = window.innerWidth < 768;
        const first = cardEls.current[0];
        const cw = first?.offsetWidth ?? 600;
        const radius = cw * (mobile ? 0.78 : 0.74);
        for (let i = 0; i < n; i++) {
          const el = cardEls.current[i];
          if (!el) continue;
          const pose = cardPose(i, p, n);
          const a = (pose.angle * Math.PI) / 180;
          const x = Math.sin(a) * radius;
          const z = (Math.cos(a) - 1) * radius;
          const y = (1 - Math.cos(a)) * radius * -0.1;
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(pose.angle * 0.55).toFixed(2)}deg)`;
          el.style.opacity = pose.opacity.toFixed(3);
          el.style.zIndex = String(pose.z);
          el.style.pointerEvents = pose.opacity < 0.2 ? "none" : "";
          const veil = el.querySelector<HTMLElement>("[data-veil]");
          if (veil) veil.style.opacity = pose.shade.toFixed(3);
          const text = el.querySelector<HTMLElement>("[data-text]");
          if (text) text.style.opacity = Math.max(0, pose.facing * 1.6 - 0.6).toFixed(3);
        }
        if (rosette.current) rosette.current.style.transform = `rotate(${(-p * 24).toFixed(2)}deg)`;
        const a = ringState(p / Math.max(1, n - 1), n).active;
        if (a !== shownActive) {
          shownActive = a;
          setActive(a);
        }
      };

      // Ease the ring towards the scroll position so wheel steps never look stepped.
      const tick = () => {
        if (Math.abs(target - pos) < 0.0005) return;
        pos = pos < 0 ? target : pos + (target - pos) * 0.16;
        render(pos);
      };

      const st = ScrollTrigger.create({
        trigger: trackEl,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          target = ringState(self.progress, n).pos;
        },
        onRefresh: (self) => {
          range.current = { start: self.start, end: self.end };
          target = ringState(self.progress, n).pos;
          render((pos = target));
        },
        onToggle: (self) => {
          root.classList.toggle("is-live", self.isActive);
          setAmbientLevel(self.isActive ? "rich" : null);
        },
      });
      range.current = { start: st.start, end: st.end };
      target = ringState(st.progress, n).pos;
      render((pos = target));
      gsap.ticker.add(tick);

      // When scrolling stops between two cards, settle on the nearer one (never near the ends).
      const settle = () => {
        if (!st.isActive) return;
        const nearest = settleTarget(st.progress, n);
        if (nearest === null) return;
        const to = scrollForIndex(nearest, n, st.start, st.end);
        const lenis = getLenis();
        if (lenis) lenis.scrollTo(to, { duration: 0.7 });
        else window.scrollTo({ top: to, behavior: "smooth" });
      };
      ScrollTrigger.addEventListener("scrollEnd", settle);
      ScrollTrigger.refresh();

      cleanup = () => {
        gsap.ticker.remove(tick);
        ScrollTrigger.removeEventListener("scrollEnd", settle);
        st.kill();
        setAmbientLevel(null);
        root.classList.remove("is-live");
        for (const el of cardEls.current) {
          if (!el) continue;
          el.style.cssText = "";
        }
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [mode, n]);

  /** Scroll (through Lenis when it runs) to the point that brings card `i` to the front. */
  const goTo = (i: number, quick = false) => {
    if (mode !== "ring") return;
    // Focusing a card can scroll the clipped stage itself sideways; undo that.
    const stage = section.current?.querySelector<HTMLElement>(".mff-ring-stage");
    if (stage) {
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    }
    const { start, end } = range.current;
    if (end <= start) return;
    const to = scrollForIndex(i, n, start, end);
    const lenis = getLenis();
    // Focus jumps the scroll at once (a smooth scroll would fight the browser's own focus
    // scrolling); the ring itself still eases round to the card. Clicks scroll smoothly.
    if (lenis) lenis.scrollTo(to, quick ? { immediate: true, force: true } : { duration: 1.2 });
    else window.scrollTo({ top: to, behavior: quick ? "auto" : "smooth" });
  };

  const ring = mode === "ring";

  return (
    <section
      ref={section}
      aria-labelledby={`${id}-title`}
      data-mode={mode}
      data-active={cards[active]?.category}
      className="mff-ring relative"
      style={{ "--n": n } as CSSProperties}
    >
      <div ref={track} className="mff-ring-track">
        <div className="mff-ring-stage">
          {ring ? (
            <div aria-hidden="true" className="mff-ring-tints">
              {cards.map((c, i) => (
                <div
                  key={c.category}
                  className="mff-ring-tint"
                  data-on={i === active ? "1" : "0"}
                  style={{ "--tint": c.tint } as CSSProperties}
                />
              ))}
            </div>
          ) : null}

          <div className="mff-ring-layout mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
            <div className="mff-ring-intro mb-10 flex flex-col gap-4 md:mb-14 md:flex-row md:items-end md:justify-between">
              <div>
                <h2
                  id={`${id}-title`}
                  className="mff-ring-heading font-heading text-[clamp(2.4rem,5vw,4.25rem)] leading-[1.02] tracking-[-0.015em] text-cream"
                >
                  {heading}
                </h2>
                <p className="mff-ring-lead mt-4 max-w-md text-base leading-relaxed text-cream/75 md:text-lg">{lead}</p>
              </div>
              {ring ? (
                <>
                  {/* Mouse-only jump list: keyboard and screen-reader users have the card links. */}
                  <ol aria-hidden="true" className="mff-ring-list">
                    {cards.map((c, i) => (
                      <li key={c.category}>
                        <button type="button" tabIndex={-1} data-on={i === active ? "1" : "0"} onClick={() => goTo(i)} className="mff-ring-item">
                          <span className="mff-ring-arrow">
                            <ArrowRight className="h-4 w-4" />
                          </span>
                          {c.label}
                        </button>
                      </li>
                    ))}
                  </ol>
                  <ol aria-hidden="true" className="mff-ring-dots">
                    {cards.map((c, i) => (
                      <li key={c.category}>
                        <button type="button" tabIndex={-1} data-on={i === active ? "1" : "0"} onClick={() => goTo(i)} className="mff-ring-dot">
                          <span className="sr-only">{c.label}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
            </div>

            <div className="mff-ring-view">
              {ring ? (
                <div ref={rosette} aria-hidden="true" className="mff-ring-rosette">
                  <Rosette />
                </div>
              ) : null}
              <ul aria-label={listLabel} className="mff-ring-cards grid grid-cols-2 gap-3 md:grid-cols-6 md:gap-5">
                {cards.map((c, i) => (
                  <li key={c.category} className={`mff-ring-cell ${SPAN[i] ?? SPAN[4]}`}>
                    <Link
                      ref={(el) => {
                        cardEls.current[i] = el;
                      }}
                      href={c.href}
                      data-tile
                      onFocus={() => goTo(i, true)}
                      className="mff-ring-card group relative block h-full overflow-hidden rounded-[1.25rem] bg-[#1b2a20] focus-visible:outline-offset-4"
                    >
                      {c.image ? (
                        <Image
                          src={c.image.url}
                          alt=""
                          fill
                          sizes="(min-width: 1280px) 48vw, (min-width: 768px) 56vw, 80vw"
                          placeholder={c.image.blur ? "blur" : "empty"}
                          blurDataURL={c.image.blur}
                          style={c.image.focus ? { objectPosition: c.image.focus } : undefined}
                          className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)] group-hover:scale-[1.03]"
                        />
                      ) : (
                        <LeafPlaceholder className="absolute inset-0 m-auto h-16 w-16 text-cream/20" />
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[linear-gradient(to_top,rgb(10_18_13/0.92)_0%,rgb(10_18_13/0.55)_38%,transparent_70%)]"
                      />
                      <div data-veil aria-hidden="true" className="mff-ring-veil absolute inset-0 bg-[#0a120d] opacity-0" />
                      <div data-text className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-6 md:p-7">
                        <div className="min-w-0">
                          <h3 className="font-heading text-[1.35rem] leading-tight text-cream sm:text-[1.7rem] md:text-[2rem]">{c.label}</h3>
                          <p className="mff-ring-line mt-1.5 hidden max-w-[28rem] text-[0.95rem] leading-snug text-cream/85 sm:block">{c.line}</p>
                          <span className="mff-ring-cta mt-4 hidden items-center gap-2 rounded-full bg-terracotta px-4 py-2.5 text-[0.85rem] leading-tight sm:px-5 sm:text-[0.95rem] font-semibold text-base transition-colors duration-200 group-hover:bg-[#d6825a]">
                            {c.cta}
                            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                          </span>
                        </div>
                        <span className="mff-ring-round hidden h-12 w-12 shrink-0 place-items-center rounded-full border border-cream/30 text-cream transition-[background-color,border-color,color,transform] duration-300 group-hover:border-leaf group-hover:bg-leaf group-hover:text-base sm:grid">
                          <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
