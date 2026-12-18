import type { SVGProps } from "react";
import { t, type Lang } from "@/i18n/t";
import { Reveal } from "@/motion/Reveal";

type P = SVGProps<SVGSVGElement>;
const icon = (p: P): P => ({
  viewBox: "0 0 48 48",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
  ...p,
});

const SproutIcon = (p: P) => (
  <svg {...icon(p)}>
    <path d="M24 42V22" />
    <path d="M24 26c0-8-6-13-15-13 0 9 6 13 15 13Z" />
    <path d="M24 22c0-7 5-12 14-12 0 8-5 12-14 12Z" />
    <path d="M14 42h20" />
  </svg>
);
const AdviceIcon = (p: P) => (
  <svg {...icon(p)}>
    <path d="M8 12a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H20l-8 7v-7a4 4 0 0 1-4-4Z" />
    <path d="M24 27c0-6-3-10-8-10 0 6 3 10 8 10Zm0 0c0-5 3-8 8-8 0 5-3 8-8 8Z" />
  </svg>
);
const DeliveryIcon = (p: P) => (
  <svg {...icon(p)}>
    <path d="M4 14h24v18H4zM28 20h8l6 7v5h-14" />
    <circle cx="12" cy="35" r="3.5" />
    <circle cx="34" cy="35" r="3.5" />
    <path d="M16 24c0-4-2.5-6-6-6 0 4 2.5 6 6 6Zm0 0c0-3 2-5 5-5 0 3-2 5-5 5Z" />
  </svg>
);

const POINTS = [
  { icon: SproutIcon, title: "home.why1Title", body: "home.why1Body" },
  { icon: AdviceIcon, title: "home.why2Title", body: "home.why2Body" },
  { icon: DeliveryIcon, title: "home.why3Title", body: "home.why3Body" },
] as const;

/** Why Plant House Manakamana Nursery: exactly the three points from the brief, no invented figures. */
export function WhyUs({ lang }: { lang: Lang }) {
  return (
    <section aria-labelledby="why-title" className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <Reveal stagger>
        <h2 id="why-title" className="max-w-5xl text-balance font-heading text-[clamp(2.4rem,5vw,4.25rem)] leading-[1.02] tracking-[-0.015em] text-cream">
          {t("home.why", lang)}
        </h2>
        <ul className="mt-14 grid gap-10 md:mt-20 md:grid-cols-3 md:gap-8">
          {POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} data-reveal-item className="border-t border-cream/15 pt-8">
              <Icon className="h-12 w-12 text-leaf" />
              <h3 className="mt-6 font-heading text-[1.6rem] leading-tight text-cream md:text-[1.85rem]">{t(title, lang)}</h3>
              <p className="mt-3 max-w-sm text-[1.05rem] leading-relaxed text-cream/80">{t(body, lang)}</p>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
