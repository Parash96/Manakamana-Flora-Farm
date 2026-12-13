"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadGsap } from "./gsap";
import { getLenis, setLenis } from "./lenisRef";
import { reducedMotion } from "./prefs";

/**
 * Smooth inertia scrolling (Lenis), driven by GSAP's ticker so ScrollTrigger stays in sync.
 * Nested scrollers (cart drawer, menu, chat) opt out with data-lenis-prevent; allowNestedScroll
 * lets any other scrollable child keep native scrolling. Off under reduced motion.
 */
export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    if (reducedMotion()) return;
    let cancelled = false;
    let cleanup = () => {};
    void Promise.all([import("lenis"), loadGsap()]).then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
      if (cancelled) return;
      const lenis = new Lenis({ allowNestedScroll: true, autoRaf: false, anchors: true, lerp: 0.1, stopInertiaOnNavigate: true });
      setLenis(lenis);
      document.documentElement.classList.add("lenis");
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      cleanup = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
        setLenis(null);
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  // New page: start at the top without easing through the old page.
  useEffect(() => {
    getLenis()?.scrollTo(0, { immediate: true, force: true });
  }, [pathname]);

  return null;
}
