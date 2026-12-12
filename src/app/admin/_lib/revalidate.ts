import { revalidatePath } from "next/cache";
import { CATEGORIES } from "@/data/types";

const LANGS = ["en", "ne"] as const;

/** Internal [lang] route paths (public URLs are rewritten later). */
export function revalidateProduct(slugs: string[], category?: string): void {
  for (const lang of LANGS) {
    for (const slug of new Set(slugs)) revalidatePath(`/${lang}/plants/${slug}`);
    revalidatePath(`/${lang}`);
    revalidatePath(`/${lang}/shop`);
    const cats = category ? [category] : [...CATEGORIES];
    for (const c of cats) revalidatePath(`/${lang}/shop/${c}`);
  }
}

export function revalidateSettings(): void {
  revalidatePath("/", "layout");
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
