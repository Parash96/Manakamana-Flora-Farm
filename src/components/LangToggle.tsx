"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type Lang } from "@/i18n/t";
import { switchLangPath } from "@/i18n/paths";

/** Links to the same page in the other language (/plants/x ↔ /ne/plants/x). */
export function LangToggle({ lang, className = "" }: { lang: Lang; className?: string }) {
  const pathname = usePathname() || "/";
  const other: Lang = lang === "en" ? "ne" : "en";
  return (
    <Link
      href={switchLangPath(pathname, other)}
      hrefLang={other}
      lang={other}
      aria-label={t("nav.switchLang", lang)}
      prefetch={false}
      className={`${className || "inline-flex"} min-h-11 items-center rounded-full border border-cream/20 px-3.5 text-sm font-medium text-cream transition-colors duration-200 hover:border-leaf hover:text-leaf`}
    >
      {t("nav.language", lang)}
    </Link>
  );
}
