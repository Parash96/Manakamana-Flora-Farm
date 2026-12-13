import { revalidatePath } from "next/cache";
import { CATEGORIES } from "@/data/types";

const LANGS = ["en", "ne"] as const;

/** Internal [lang] route paths (public URLs are rewritten later). */
export function revalidateProduct(slugs: string[], category?: string): void {
  // The [lang] root layout embeds the catalog (cart repricing, search index), so every public
  // page depends on product data.
  revalidatePath("/[lang]", "layout");
  for (const lang of LANGS) {
    for (const slug of new Set(slugs)) revalidatePath(`/${lang}/plants/${slug}`);
    revalidatePath(`/${lang}`);
    revalidatePath(`/${lang}/shop`);
    const cats = category ? [category] : [...CATEGORIES];
    for (const c of cats) revalidatePath(`/${lang}/shop/${c}`);
  }
}

/** Settings (WhatsApp, contacts, hours…) render in the public [lang] root layout. */
export function revalidateSettings(): void {
  revalidatePath("/[lang]", "layout");
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
