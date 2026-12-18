import type { Metadata } from "next";
import "@/styles/globals.css";
import { LogoMark } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Page not found | Plant House Manakamana Nursery",
  robots: { index: false },
};

/** 404 for URLs outside every root layout (the public [lang] tree has its own not-found). */
export default function GlobalNotFound() {
  return (
    <html lang="en" className="antialiased">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
        <LogoMark className="h-16 w-16" />
        <p className="font-heading text-7xl text-leaf">404</p>
        <h1 className="font-heading text-4xl text-cream">Page not found</h1>
        <p className="max-w-md text-lg text-cream/75">We couldn&apos;t find that page. It may have moved, or the link may be mistyped.</p>
        <a href="/shop" className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-6 font-semibold text-base">
          Browse all plants
        </a>
      </body>
    </html>
  );
}
