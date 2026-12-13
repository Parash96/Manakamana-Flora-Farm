import Link from "next/link";
import type { Category, Subcategory } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { t, type DictKey, type Lang } from "@/i18n/t";

const SUBS: Subcategory[] = ["winter", "summer"];

/** All / Winter / Summer tabs for the seasonal category. They are links (`?sub=`), so they work without JS. */
export function CategoryTabs({ lang, category, active }: { lang: Lang; category: Category; active: Subcategory | null }) {
  const href = (sub: Subcategory | null) => localePath(lang, `/shop/${category}${sub ? `?sub=${sub}` : ""}`);
  const tab = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-full px-5 text-[0.95rem] font-medium transition-colors duration-200 ${
      on ? "bg-cream text-base" : "border border-cream/25 text-cream hover:bg-cream/10"
    }`;
  return (
    <nav aria-label={t("shop.tabsLabel", lang, { name: t(`cat.${category}` as DictKey, lang) })} className="flex flex-wrap gap-2">
      <Link href={href(null)} scroll={false} replace aria-current={active === null ? "page" : undefined} className={tab(active === null)}>
        {t("shop.tabAll", lang)}
      </Link>
      {SUBS.map((s) => (
        <Link key={s} href={href(s)} scroll={false} replace aria-current={active === s ? "page" : undefined} className={tab(active === s)}>
          {t(`cat.${s}` as DictKey, lang)}
        </Link>
      ))}
    </nav>
  );
}
