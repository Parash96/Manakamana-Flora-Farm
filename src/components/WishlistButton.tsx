"use client";

import { useState } from "react";
import { useWishlist } from "@/wishlist/useWishlist";
import { t, type Lang } from "@/i18n/t";
import { HeartIcon } from "./icons";

/** Heart toggle with a small pop when saved. */
export function WishlistButton({ productId, name, lang, className = "" }: { productId: string; name: string; lang: Lang; className?: string }) {
  const { has, toggle } = useWishlist();
  const on = has(productId);
  const [pop, setPop] = useState(0);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t(on ? "wishlist.remove" : "wishlist.add", lang, { name })}
      onClick={() => {
        if (!on) setPop((n) => n + 1);
        toggle(productId);
      }}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-cream/90 text-base shadow-sm backdrop-blur transition-[transform,background-color] duration-200 hover:scale-105 active:scale-95 ${className}`}
    >
      <HeartIcon key={pop} filled={on} width={20} height={20} className={`${on ? "text-terracotta" : ""} ${pop ? "mff-heart-pop" : ""}`} />
    </button>
  );
}
