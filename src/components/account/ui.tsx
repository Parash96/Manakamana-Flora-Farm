import type { ReactNode } from "react";

export const accInput =
  "h-12 w-full rounded-xl border border-cream/25 bg-cream/[0.06] px-4 text-base text-cream outline-none transition-colors placeholder:text-cream/40 hover:border-cream/50 focus-visible:border-leaf";
export const accButton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-terracotta px-8 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70";
export const accGhost =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-cream/30 px-6 font-medium text-cream transition-colors duration-200 hover:bg-cream/10 active:scale-[0.98] disabled:opacity-60";
export const accLink = "underline underline-offset-4 text-leaf hover:text-cream";

export function AccField({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-cream/90">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-sm text-cream/60">{hint}</p> : null}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: ReactNode }) {
  return kind === "error" ? (
    <p role="alert" className="rounded-xl border border-terracotta/50 bg-terracotta/10 px-4 py-3 text-sm text-cream">
      {children}
    </p>
  ) : (
    <p role="status" className="rounded-xl border border-leaf/40 bg-leaf/10 px-4 py-3 text-sm text-cream">
      {children}
    </p>
  );
}

/** Centred card used by every logged-out account page. */
export function AccountCard({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <div className="mx-auto w-full max-w-md">
        <h1 className="display text-display-3 text-cream">{title}</h1>
        {lead ? <p className="mt-3 text-base text-cream/75">{lead}</p> : null}
        <div className="mt-8 space-y-5">{children}</div>
      </div>
    </div>
  );
}
