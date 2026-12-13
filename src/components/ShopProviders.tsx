"use client";

import type { ReactNode } from "react";
import type { Lang } from "@/i18n/t";
import type { CatalogEntry } from "@/shop/catalog";
import { CartProvider } from "@/cart/useCart";
import { WishlistProvider } from "@/wishlist/useWishlist";

/** Client state shared by every public page: cart (+ drawer) and wishlist. */
export function ShopProviders({ lang, catalog, children }: { lang: Lang; catalog: CatalogEntry[]; children: ReactNode }) {
  return (
    <CartProvider lang={lang} catalog={catalog}>
      <WishlistProvider>{children}</WishlistProvider>
    </CartProvider>
  );
}
