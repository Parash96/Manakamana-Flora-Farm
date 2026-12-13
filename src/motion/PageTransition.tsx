"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { reducedMotion } from "./prefs";

const COVER_MS = 240;
const REVEAL_MS = 300;
const SAFETY_MS = 1400;

/**
 * Leaf-green panel wipe between routes (client navigations only, ~540 ms in total): it sweeps in
 * when an internal link is clicked and sweeps out once the new path has rendered. It starts
 * off-screen, so it never hides the first paint, crawlers or no-JS visitors.
 */
export function PageTransition() {
  const panel = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const started = useRef(0);
  const safety = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reveal = () => {
    const el = panel.current;
    if (!el || el.dataset.state !== "cover") return;
    clearTimeout(safety.current);
    const wait = Math.max(0, COVER_MS - (performance.now() - started.current));
    setTimeout(() => {
      el.dataset.state = "reveal";
      setTimeout(() => {
        if (el.dataset.state === "reveal") el.dataset.state = "idle";
      }, REVEAL_MS + 20);
    }, wait);
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reducedMotion()) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.dataset.noTransition !== undefined) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) return;
      const el = panel.current;
      if (!el) return;
      started.current = performance.now();
      el.dataset.state = "cover";
      clearTimeout(safety.current);
      safety.current = setTimeout(reveal, SAFETY_MS);
    };
    // Capture phase: next/link calls preventDefault before a bubbling listener would see the click.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return <div ref={panel} aria-hidden="true" data-state="idle" className="mff-wipe" />;
}
