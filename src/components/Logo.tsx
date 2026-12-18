import type { Lang } from "@/i18n/t";

/**
 * Leaf mark + "Plant House" over "Manakamana Nursery" (same drawing as public/logo.svg), set in HTML so
 * the self-hosted Fraunces/Inter render it. Links around it carry the full name as aria-label.
 */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <path d="M32 6C48 14 56 28 50 42C46 52 38 57 32 58C26 57 18 52 14 42C8 28 16 14 32 6Z" fill="#7BC67B" />
      <path d="M32 58V24M32 46L24 38M32 38L40 30M32 30L25 24" stroke="#0F1A14" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}


export function Logo({ lang, size = "md" }: { lang?: Lang; size?: "md" | "lg" }) {
  const lg = size === "lg";
  const ne = lang === "ne";
  // Reads "Plant House" over "Manakamana Nursery" (the full name, in order); the small line
  // shortens to "Manakamana" under 400px so the header never overflows.
  const top = ne ? "प्लान्ट हाउस" : "Plant House";
  const nameWord = ne ? "मनकामना" : "Manakamana";
  const nurseryWord = ne ? "नर्सरी" : "Nursery";
  const track = ne ? "" : lg ? "tracking-[0.3em]" : "tracking-[0.14em] min-[400px]:tracking-[0.22em]";
  return (
    <span className="inline-flex items-center gap-2 min-[360px]:gap-2.5">
      <LogoMark className={lg ? "h-12 w-12" : "h-8 w-8 min-[360px]:h-9 min-[360px]:w-9"} />
      <span className="flex flex-col leading-none">
        <span className={`font-heading font-semibold tracking-tight text-cream ${lg ? "text-2xl" : "text-[1.02rem] min-[360px]:text-[1.15rem]"}`}>{top}</span>{" "}
        <span className={`mt-1 font-sans font-medium uppercase text-leaf ${track} ${lg ? "text-xs" : ne ? "text-[0.72rem]" : "text-[0.58rem] min-[400px]:text-[0.6rem]"}`}>
          {nameWord}
          {lg ? (
            ` ${nurseryWord}`
          ) : (
            <span className="hidden min-[400px]:inline">{` ${nurseryWord}`}</span>
          )}
        </span>
      </span>
    </span>
  );
}
