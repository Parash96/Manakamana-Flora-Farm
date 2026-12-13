"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { getLenis } from "@/motion/lenisRef";
import { ringAllowed } from "@/motion/prefs";
import { setAmbientLevel } from "@/motion/ambientBus";
import { cardPose, easeTurn } from "@/motion/ring";
import { createWheelStepper, swipeStep, TURN_MS } from "@/motion/ringGesture";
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
 * Home "What are you looking for?" — the five categories on a ring of cards (activetheory-style,
 * with the shop's own photos and palette).
 *
 * - Server HTML is a plain grid of five links (no JS / reduced motion keep it).
 * - With motion allowed it becomes a one-screen 3D stage. It is not scroll-scrubbed: while the
 *   pointer is over the section, each wheel gesture (a notch, or one touchpad stroke with its
 *   inertia) turns the ring exactly one card with an eased ~0.8 s turn (ringGesture.ts decides;
 *   captured wheel events never reach Lenis). Past the last card (or before the first) the wheel
 *   is released and the page scrolls on to Featured plants. With the pointer elsewhere the wheel
 *   just scrolls the page. If the section is part-way on screen, a gesture towards it docks it.
 * - Touch: a horizontal swipe turns one card; vertical swipes scroll the page.
 * - Keyboard: ←/→ (and ↑/↓ on a focused card) turn one card; Tab to a card brings it to the front.
 * - Every card (front or side) is a link to its category page. The side list (desktop) and dots
 *   (phone) turn the ring to that card. Screen readers get the five links as a normal list.
 * - While on screen the site-wide petal layer is asked for its richest setting, and the
 *   section's tint follows the front card.
 */
export function CategoryRing({ cards, heading, lead, listLabel, id = "categories" }: { cards: RingCard[]; heading: string; lead: string; listLabel: string; id?: string }) {
  const n = cards.length;
  const [mode, setMode] = useState<"static" | "ring">("static");
  const [active, setActive] = useState(0);
  const section = useRef<HTMLElement>(null);
  const cardEls = useRef<(HTMLAnchorElement | null)[]>([]);
  const rosette = useRef<HTMLDivElement>(null);
  /** Card being turned to (ahead of the animation) and the animated position. */
  const index = useRef(0);
  const pos = useRef(0);
  const turnRef = useRef<(i: number) => void>(() => {});
  const dockRef = useRef<(immediate?: boolean) => void>(() => {});

  useEffect(() => {
    if (ringAllowed()) setMode("ring");
  }, []);

  useEffect(() => {
    if (mode !== "ring") return;
    const root = section.current;
    if (!root) return;
    let raf = 0;

    const render = (p: number) => {
      const mobile = window.innerWidth < 768;
      const cw = cardEls.current[0]?.offsetWidth ?? 600;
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
        // Cards you can see are clickable (side cards too); only the hidden back ones are not.
        el.style.pointerEvents = pose.opacity < 0.2 ? "none" : "";
        const veil = el.querySelector<HTMLElement>("[data-veil]");
        if (veil) veil.style.opacity = pose.shade.toFixed(3);
        const text = el.querySelector<HTMLElement>("[data-text]");
        if (text) text.style.opacity = Math.max(0, pose.facing * 1.6 - 0.6).toFixed(3);
      }
      if (rosette.current) rosette.current.style.transform = `rotate(${(-p * 24).toFixed(2)}deg)`;
    };

    /** Eased turn from wherever the ring is now to card `i` (interrupting a running turn). */
    const turn = (i: number) => {
      const to = Math.min(n - 1, Math.max(0, i));
      index.current = to;
      setActive(to);
      cancelAnimationFrame(raf);
      const from = pos.current;
      if (from === to) return render(to);
      const t0 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / TURN_MS);
        pos.current = from + (to - from) * easeTurn(k);
        render(pos.current);
        root.classList.toggle("is-turning", k < 1);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    turnRef.current = turn;

    /** Scroll the page so the section fills the screen. */
    const dock = (immediate = false) => {
      const top = window.scrollY + root.getBoundingClientRect().top;
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(top, immediate ? { immediate: true, force: true } : { duration: TURN_MS / 1000, force: true });
      else window.scrollTo({ top, behavior: immediate ? "auto" : "smooth" });
    };
    dockRef.current = dock;

    const stepper = createWheelStepper();
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch-zoom
      const rect = root.getBoundingClientRect();
      const vh = window.innerHeight;
      const d = stepper.feed(
        { t: e.timeStamp, dx: e.deltaX, dy: e.deltaY, line: e.deltaMode !== 0 },
        { index: index.current, n, engaged: Math.abs(rect.top) < vh * 0.6, offset: rect.top },
      );
      if (!d.capture) return;
      // Ours: keep it from the page and from Lenis (which listens on window).
      e.preventDefault();
      e.stopPropagation();
      (e as WheelEvent & { lenisStopPropagation?: boolean }).lenisStopPropagation = true;
      if (d.action === "step") turn(index.current + d.dir);
      else if (d.action === "dock") dock();
    };
    root.addEventListener("wheel", onWheel, { passive: false });

    // Touch: one horizontal swipe = one card; vertical movement is left to the page.
    let touch: { x: number; y: number } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      touch = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
    };
    const onTouchEnd = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (!touch || !t) return;
      const s = swipeStep(t.clientX - touch.x, t.clientY - touch.y);
      touch = null;
      const next = index.current + s;
      if (s !== 0 && next >= 0 && next < n) turn(next);
    };
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchend", onTouchEnd, { passive: true });

    // Rich petals and live will-change only while the ring is on screen.
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              const on = !!entry?.isIntersecting;
              root.classList.toggle("is-live", on);
              setAmbientLevel(on ? "rich" : null);
            },
            { threshold: 0.5 },
          );
    io?.observe(root);

    const onResize = () => render(pos.current);
    window.addEventListener("resize", onResize);
    render(pos.current);

    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("resize", onResize);
      io?.disconnect();
      setAmbientLevel(null);
      root.classList.remove("is-live", "is-turning");
      turnRef.current = () => {};
      for (const el of cardEls.current) if (el) el.style.cssText = "";
    };
  }, [mode, n]);

  /** Keyboard focus on a card (not a mouse press, which must stay a click) brings it round. */
  const onCardFocus = (i: number, el: HTMLElement) => {
    if (mode !== "ring") return;
    let keyboard = true;
    try {
      keyboard = el.matches(":focus-visible");
    } catch {
      /* old engines: assume keyboard */
    }
    if (!keyboard) return;
    // Focusing a card can scroll the clipped stage sideways; undo that, and put the section in place.
    const stage = section.current?.querySelector<HTMLElement>(".mff-ring-stage");
    if (stage) {
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    }
    const top = section.current?.getBoundingClientRect().top ?? 0;
    if (Math.abs(top) > 4) dockRef.current(true);
    if (i !== index.current) turnRef.current(i);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (mode !== "ring" || e.altKey || e.ctrlKey || e.metaKey) return;
    const onCard = e.target instanceof HTMLElement && e.target.classList.contains("mff-ring-card");
    const dir = e.key === "ArrowRight" || (onCard && e.key === "ArrowDown") ? 1 : e.key === "ArrowLeft" || (onCard && e.key === "ArrowUp") ? -1 : 0;
    if (!dir) return;
    const next = index.current + dir;
    if (next < 0 || next >= n) return;
    e.preventDefault();
    turnRef.current(next);
    if (onCard) cardEls.current[next]?.focus({ preventScroll: true });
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
      onKeyDown={onKeyDown}
    >
      <div className="mff-ring-track">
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
                        <button type="button" tabIndex={-1} data-on={i === active ? "1" : "0"} onClick={() => turnRef.current(i)} className="mff-ring-item">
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
                        <button type="button" tabIndex={-1} data-on={i === active ? "1" : "0"} onClick={() => turnRef.current(i)} className="mff-ring-dot">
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
                      onFocus={(e) => onCardFocus(i, e.currentTarget)}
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
