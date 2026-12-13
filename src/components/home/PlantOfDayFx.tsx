"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { t, type Lang } from "@/i18n/t";
import { formatNumber } from "@/i18n/formatNumber";
import { finePointer, reducedMotion } from "@/motion/prefs";

const PETAL_COLOURS = ["#f2a7b8", "#f08c74", "#e3875f", "#f4d27a", "#7bc67b", "#d98a62"];

/** One-off burst of petals from the middle of `host` (WAAPI; the petals remove themselves). */
function bloom(host: HTMLElement) {
  if (typeof HTMLElement.prototype.animate !== "function") return;
  const count = 28;
  const reach = Math.max(260, host.offsetWidth * 0.62);
  for (let i = 0; i < count; i++) {
    const p = document.createElement("i");
    p.className = "mff-potd-petal";
    p.setAttribute("aria-hidden", "true");
    p.style.background = PETAL_COLOURS[i % PETAL_COLOURS.length];
    host.appendChild(p);
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const r = reach * (0.45 + Math.random() * 0.55);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 0.75 - 20;
    const spin = (Math.random() - 0.5) * 720;
    const size = 0.8 + Math.random() * 0.9;
    p.animate(
      [
        { transform: `translate(-50%, -50%) scale(0.2) rotate(0deg)`, opacity: 0 },
        { transform: `translate(calc(-50% + ${x * 0.5}px), calc(-50% + ${y * 0.5}px)) scale(${size}) rotate(${spin * 0.4}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${x * 0.85}px), calc(-50% + ${y * 0.85 + 30}px)) scale(${size}) rotate(${spin * 0.8}deg)`, opacity: 0.95, offset: 0.7 },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y + 90}px)) scale(${size * 0.8}) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 2300 + Math.random() * 700, delay: i * 14, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" },
    ).finished.then(
      () => p.remove(),
      () => p.remove(),
    );
  }
}

/**
 * The photo's frame: a turning glow (CSS), a petal burst the first time half of it is on screen,
 * and (mouse only) a tilt that follows the pointer with the photo drifting the other way.
 */
export function PlantOfDayStage({ className = "", children }: { className?: string; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el || reducedMotion()) return;
    el.dataset.fx = "1";
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        ([e]) => {
          if (!e?.isIntersecting) return;
          io?.disconnect();
          el.dataset.bloomed = "1";
          bloom(el);
        },
        { threshold: 0.5 },
      );
      io.observe(el);
    }
    if (!finePointer()) return () => io?.disconnect();
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
        el.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
        el.style.setProperty("--px", `${(-x * 18).toFixed(1)}px`);
        el.style.setProperty("--py", `${(-y * 14).toFixed(1)}px`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      for (const v of ["--ry", "--rx", "--px", "--py"]) el.style.removeProperty(v);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={host} className={`mff-potd-stage relative ${className}`}>
      <div className="mff-potd-frame">
        <div className="mff-potd-tilt">{children}</div>
      </div>
    </div>
  );
}

/** "New plant in 5h 12m": time left until the next Nepal midnight (`until`, from the server). */
export function NextPlantCountdown({ until, lang }: { until: string; lang: Lang }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, new Date(until).getTime() - now);
  const mins = Math.ceil(left / 60_000);
  const text =
    mins <= 0
      ? t("home.potdSoon", lang)
      : t("home.potdNext", lang, {
          time: t("home.potdTime", lang, { h: formatNumber(Math.floor(mins / 60), lang), m: formatNumber(mins % 60, lang) }),
        });
  return (
    <p className="mff-potd-next mt-8 inline-flex items-center gap-2.5 text-sm text-cream/75" suppressHydrationWarning>
      <span aria-hidden="true" className="mff-potd-clock" />
      <span suppressHydrationWarning>{text}</span>
    </p>
  );
}
