import { CATEGORIES, type Category } from "@/data/types";
import { CATEGORY_PHOTOS, categoryPhotoUrl } from "@/data/seed/categoryPhotos";
import categoryImages from "@/data/seed/categoryImages.json";
import { localePath } from "@/i18n/paths";
import { t, type DictKey, type Lang } from "@/i18n/t";
import type { RingCard } from "./CategoryRing";

/** Section tint per category while its card is in front (matches each photo's main colour). */
export const CATEGORY_TINT: Record<Category, string> = {
  perennials: "#e3875f",
  seasonal: "#e8b83a",
  indoor: "#4f9d5f",
  fruit: "#d2463c",
  supplies: "#c27a4a",
};

const blurs = categoryImages as Record<string, { blur?: string }>;

/** Server-side: the five home-carousel cards (label, line, CTA, link, photo, tint) in `lang`. */
export function categoryCards(lang: Lang): RingCard[] {
  return CATEGORIES.map((c) => {
    const label = t(`cat.${c}` as DictKey, lang);
    const blur = blurs[c]?.blur;
    return {
      category: c,
      href: localePath(lang, `/shop/${c}`),
      label,
      line: t(`home.catLine.${c}` as DictKey, lang),
      cta: t("home.ringCta", lang, { name: label }),
      tint: CATEGORY_TINT[c],
      image: { url: categoryPhotoUrl(c), focus: CATEGORY_PHOTOS[c].focus, ...(blur ? { blur } : {}) },
    };
  });
}
