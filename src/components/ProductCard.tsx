"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { useCart } from "@/cart/useCart";
import { defaultOptionKey } from "@/shop/catalog";
import type { CardProduct } from "@/shop/cardProduct";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { OptionPicker } from "./OptionPicker";
import { Price } from "./Price";
import { WishlistButton } from "./WishlistButton";
import { BagIcon, LeafPlaceholder } from "./icons";

/** Grid columns: 2 on phones, 3 from md, 4 from xl (keep in sync with the grids that use cards). */
export const CARD_SIZES = "(min-width: 1280px) 22vw, (min-width: 768px) 31vw, 48vw";

/**
 * Plant card: photo on cream, names (local name first on /ne), short description, the price of
 * the chosen option, an option picker, Add to cart and a wishlist heart.
 */
export function ProductCard({ product, lang, priority = false, sizes = CARD_SIZES }: { product: CardProduct; lang: Lang; priority?: boolean; sizes?: string }) {
  const { add } = useCart();
  const [optionKey, setOptionKey] = useState(() => defaultOptionKey(product) ?? "");
  const addBtn = useRef<HTMLButtonElement>(null);
  const option = product.options.find((o) => o.key === optionKey);
  const available = Boolean(option && option.inStock && product.inStock);
  const shown = option ?? product.options[0];
  const href = localePath(lang, `/plants/${product.slug}`);
  const image = product.images[0];
  const primary = lang === "ne" ? product.localName : product.name;
  const secondary = lang === "ne" ? product.name : product.localName;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.25rem] bg-cream text-base transition-transform duration-300 ease-out hover:-translate-y-0.5">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        data-cursor={t("card.cursorView", lang)}
        className="relative block aspect-[4/5] overflow-hidden bg-[#e7e2d3]"
      >
        {image ? (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            sizes={sizes}
            priority={priority}
            placeholder={product.blur ? "blur" : "empty"}
            blurDataURL={product.blur}
            className="object-cover transition-transform duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)] group-hover:scale-[1.03]"
          />
        ) : (
          <LeafPlaceholder className="absolute inset-0 m-auto h-16 w-16 text-base/20" />
        )}
      </Link>
      <WishlistButton productId={product.id} name={product.name} lang={lang} className="absolute top-3 right-3 z-20" />

      <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <h3 className="font-heading text-[1.05rem] leading-snug font-semibold sm:text-[1.2rem]">
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] hover:underline" data-cursor={t("card.cursorView", lang)}>
            <span lang={lang === "ne" ? "ne" : "en"}>{primary}</span>
          </Link>
        </h3>
        <p lang={lang === "ne" ? "en" : "ne"} className="-mt-1.5 text-[0.85rem] text-base/70">
          {secondary}
        </p>
        <p className="line-clamp-2 hidden text-sm text-base/75 sm:block">{product.shortDescription}</p>

        <div className="relative z-10 mt-auto flex flex-col gap-2 pt-2">
          {shown && optionKey !== "" ? <Price amount={shown.price} lang={lang} className="text-[1.05rem] font-semibold" /> : null}
          {product.options.length > 1 ? (
            <OptionPicker
              options={product.options}
              value={optionKey}
              onChange={setOptionKey}
              lang={lang}
              disabled={!product.inStock || optionKey === ""}
            />
          ) : shown ? (
            <p className="text-[0.85rem] text-base/70">{shown.label[lang]}</p>
          ) : null}
          <button
            ref={addBtn}
            type="button"
            disabled={!available}
            data-cursor={available ? t("card.cursorAdd", lang) : undefined}
            onClick={() => option && add(product, option.key, 1, { from: addBtn.current })}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-base px-4 text-sm font-semibold text-cream transition-[transform,background-color] duration-200 hover:bg-[#1d3326] active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-base/15 disabled:text-base/60"
          >
            {available ? <BagIcon width={18} height={18} /> : null}
            {available ? t("cart.add", lang) : t("common.outOfStock", lang)}
          </button>
        </div>
      </div>
    </article>
  );
}
