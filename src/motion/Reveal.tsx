"use client";

import { createElement, useEffect, useRef, type ReactNode } from "react";
import { loadGsap } from "./gsap";
import { reducedMotion } from "./prefs";

type Tag = "section" | "div" | "ul" | "ol" | "article" | "header" | "footer" | "aside";

const HEADINGS = "h1, h2, [data-reveal-heading]";

/** Only content that starts below the fold is animated, so nothing visible on load ever hides. */
function belowFold(el: Element): boolean {
  return el.getBoundingClientRect().top > window.innerHeight * 0.92;
}

/**
 * Scroll reveals. Headings (h1/h2 or [data-reveal-heading]) split into lines that rise out of a
 * mask; with `stagger`, items ([data-reveal-item], else the direct children that aren't
 * headings) fade and slide in one after another. Server HTML is always fully visible — JS hides
 * only what is still below the fold, so crawlers, no-JS and the first paint see everything.
 * Under reduced motion it is a plain opacity fade.
 */
export function Reveal({
  as = "div",
  stagger = false,
  className,
  children,
  id,
}: {
  as?: Tag;
  stagger?: boolean;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined" || typeof IntersectionObserver === "undefined") return;
    const headings = Array.from(el.querySelectorAll<HTMLElement>(HEADINGS)).filter(belowFold);
    let items: HTMLElement[] = [];
    if (stagger) {
      const marked = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal-item]"));
      items = (marked.length ? marked : (Array.from(el.children) as HTMLElement[]).filter((c) => !c.matches(HEADINGS))).filter(belowFold);
    }
    if (headings.length === 0 && items.length === 0) return;

    if (reducedMotion()) {
      const targets = [...headings, ...items];
      for (const t of targets) t.style.opacity = "0";
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            const t = e.target as HTMLElement;
            io.unobserve(t);
            t.style.transition = "opacity 0.4s ease";
            t.style.opacity = "1";
          }
        },
        { rootMargin: "0px 0px -8% 0px" },
      );
      targets.forEach((t) => io.observe(t));
      return () => {
        io.disconnect();
        targets.forEach((t) => {
          t.style.opacity = "";
          t.style.transition = "";
        });
      };
    }

    let ctx: { revert(): void } | null = null;
    let cancelled = false;
    void loadGsap().then(({ gsap, ScrollTrigger, SplitText }) => {
      if (cancelled) return;
      ctx = gsap.context(() => {
        for (const h of headings) {
          SplitText.create(h, {
            type: "lines",
            mask: "lines",
            linesClass: "mff-line",
            autoSplit: true,
            onSplit(self) {
              return gsap.from(self.lines, {
                yPercent: 110,
                duration: 1.05,
                ease: "expo.out",
                stagger: 0.09,
                scrollTrigger: { trigger: h, start: "top 88%", once: true },
              });
            },
          });
        }
        if (items.length) {
          gsap.set(items, { y: 36, opacity: 0 });
          ScrollTrigger.batch(items, {
            start: "top 92%",
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, { y: 0, opacity: 1, duration: 0.9, ease: "power3.out", stagger: 0.08, overwrite: true }),
          });
        }
      }, el);
    });
    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [stagger]);

  return createElement(as, { ref, className, id }, children);
}
