"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { finePointer, reducedMotion } from "./prefs";

/**
 * Magnetic wrapper for primary CTAs: the child drifts toward the pointer (fine pointers only,
 * never under reduced motion) and springs back on leave. Pure transforms, no layout work.
 */
export function Magnetic({ children, strength = 0.28, className = "" }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !finePointer()) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * strength;
      const y = (e.clientY - (r.top + r.height / 2)) * strength;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transition = "transform 0.2s ease-out";
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      el.style.transition = "transform 0.6s cubic-bezier(0.2, 1.4, 0.4, 1)";
      el.style.transform = "translate3d(0, 0, 0)";
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [strength]);

  return (
    <span ref={ref} className={`${/\b(block|flex|grid)\b/.test(className) ? "" : "inline-block "}will-change-transform ${className}`}>
      {children}
    </span>
  );
}
