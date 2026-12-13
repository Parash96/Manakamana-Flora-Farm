"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/cart/useCart";
import { t, type Lang } from "@/i18n/t";
import { formatNumber } from "@/i18n/formatNumber";
import { CART_BUMP_EVENT } from "@/motion/flyToCart";
import { BagIcon } from "./icons";

/** Header cart button with a live count; bounces when the fly-to-cart dot lands. */
export function CartBadge({ lang }: { lang: Lang }) {
  const { count, open } = useCart();
  const badge = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const onBump = () => {
      const el = badge.current;
      if (!el) return;
      el.classList.remove("mff-bump");
      void el.offsetWidth; // restart the animation
      el.classList.add("mff-bump");
    };
    window.addEventListener(CART_BUMP_EVENT, onBump);
    return () => window.removeEventListener(CART_BUMP_EVENT, onBump);
  }, []);

  return (
    <button
      type="button"
      onClick={open}
      data-cart-target
      data-cursor={t("nav.cart", lang)}
      aria-label={t("nav.cartCount", lang, { n: count })}
      className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition-colors duration-200 hover:bg-cream/10 active:scale-95"
    >
      <BagIcon width={22} height={22} />
      <span
        ref={badge}
        data-testid="cart-count"
        aria-hidden="true"
        className={`absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-terracotta px-1 text-[0.7rem] leading-none font-semibold text-base tabular-nums transition-transform duration-200 ${count > 0 ? "scale-100" : "scale-0"}`}
      >
        {formatNumber(count, lang)}
      </span>
    </button>
  );
}
