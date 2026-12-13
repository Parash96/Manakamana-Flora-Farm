"use client";

import Link from "next/link";
import { useCart } from "@/cart/useCart";
import { useWishlist } from "@/wishlist/useWishlist";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import type { CardProduct } from "@/shop/cardProduct";
import { ProductCard } from "./ProductCard";
import { LeafPlaceholder } from "./icons";

/** Saved plants, matched against the compact catalog the layout already provides. */
export function WishlistView({ lang }: { lang: Lang }) {
  const { ids, toggle } = useWishlist();
  const { catalog, ready } = useCart();
  const items = ids.flatMap((id) => {
    const c = catalog.get(id);
    return c ? [c] : [];
  });

  if (!ready) return <div className="min-h-64" aria-busy="true" />;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-5 rounded-[1.5rem] border border-cream/15 px-6 py-16 text-center">
        <LeafPlaceholder className="h-14 w-14 text-leaf/70" />
        <p className="max-w-md text-lg text-cream/80">{t("wishlist.empty", lang)}</p>
        <Link
          href={localePath(lang, "/shop")}
          className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a]"
        >
          {t("wishlist.emptyCta", lang)}
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
      {items.map((c) => {
        const card: CardProduct = {
          id: c.id,
          slug: c.slug,
          name: c.name,
          localName: c.localName,
          shortDescription: "",
          category: c.category,
          images: c.image ? [{ url: c.image, alt: c.name }] : [],
          options: c.options,
          inStock: c.inStock,
        };
        return (
          <li key={c.id} className="flex flex-col gap-2">
            <div className="flex-1">
              <ProductCard product={card} lang={lang} />
            </div>
            <button
              type="button"
              onClick={() => toggle(c.id)}
              className="mff-underline relative min-h-11 self-center text-sm text-cream/75 transition-colors hover:text-terracotta"
            >
              {t("wishlist.removeBtn", lang)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
