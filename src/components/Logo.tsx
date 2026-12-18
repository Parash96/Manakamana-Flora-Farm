import type { Lang } from "@/i18n/t";

/**
 * Leaf mark + "Manakamana" over "Plant House Nursery" (same drawing as public/logo.svg), set in HTML so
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
  void lang;
  const lg = size === "lg";
  return (
    <span className="inline-flex items-center gap-2 min-[360px]:gap-2.5">
      <LogoMark className={lg ? "h-12 w-12" : "h-8 w-8 min-[360px]:h-9 min-[360px]:w-9"} />
      <span className="flex flex-col leading-none">
        <span className={`font-heading font-semibold tracking-tight text-cream ${lg ? "text-2xl" : "text-[1.02rem] min-[360px]:text-[1.15rem]"}`}>Manakamana</span>{" "}
        <span className={`mt-1 font-sans font-medium uppercase text-leaf ${lg ? "text-xs tracking-[0.3em]" : "text-[0.58rem] tracking-[0.18em] min-[400px]:text-[0.6rem] min-[400px]:tracking-[0.26em]"}`}>
          {lg ? (
            "Plant House Nursery"
          ) : (
            <>
              <span className="min-[400px]:hidden">Plant House</span>
              <span className="hidden min-[400px]:inline">Plant House Nursery</span>
            </>
          )}
        </span>
      </span>
    </span>
  );
}
