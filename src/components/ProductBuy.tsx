"use client";

import { useRef, useState } from "react";
import { useCart } from "@/cart/useCart";
import type { Product } from "@/data/types";
import { openChat } from "@/chat/chatBus";
import { t, type Lang } from "@/i18n/t";
import { defaultOptionKey } from "@/shop/catalog";
import { isAvailable } from "@/shop/query";
import { Price } from "./Price";
import { QtyStepper } from "./QtyStepper";
import { WishlistButton } from "./WishlistButton";
import { BagIcon, ChatIcon } from "./icons";

export type BuyProduct = Pick<Product, "id" | "slug" | "name" | "options" | "inStock" | "priceIsReference">;

/**
 * The purchase panel of a product page: price of the chosen option, a radio group of the
 * options (out-of-stock ones disabled and labelled), stock status, quantity, Add to cart,
 * "Ask about this plant" and the wishlist heart.
 */
export function ProductBuy({ product, lang }: { product: BuyProduct; lang: Lang }) {
  const { add } = useCart();
  const [optionKey, setOptionKey] = useState(() => defaultOptionKey(product) ?? "");
  const [qty, setQty] = useState(1);
  const addBtn = useRef<HTMLButtonElement>(null);
  const option = product.options.find((o) => o.key === optionKey);
  const sellable = isAvailable(product); // plant on AND at least one option on
  const available = Boolean(option && option.inStock && sellable);
  const shown = sellable ? option : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {shown ? (
            <span data-testid="price" className="font-heading text-[2.25rem] leading-none text-cream tabular-nums">
              <Price amount={shown.price} lang={lang} />
            </span>
          ) : null}
          <span
            data-testid="stock"
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
              sellable ? "bg-leaf/15 text-leaf" : "bg-terracotta/20 text-[#f0a584]"
            }`}
          >
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${sellable ? "bg-leaf" : "bg-terracotta"}`} />
            {sellable ? t("common.inStock", lang) : t("common.outOfStock", lang)}
          </span>
        </div>
        {product.priceIsReference && shown ? <p className="mt-2 text-sm text-cream/60">{t("opt.referencePrice", lang)}</p> : null}
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-medium tracking-wide text-cream/70">{t("product.options", lang)}</legend>
        <div role="radiogroup" aria-label={t("product.options", lang)} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {product.options.map((o) => {
            const off = !o.inStock || !sellable;
            return (
              <label key={o.key} className={`relative block ${off ? "cursor-not-allowed" : "cursor-pointer"}`}>
                <input
                  type="radio"
                  name={`option-${product.id}`}
                  value={o.key}
                  checked={optionKey === o.key}
                  disabled={off}
                  onChange={() => setOptionKey(o.key)}
                  className="peer sr-only"
                />
                <span className="flex min-h-[4.25rem] flex-col justify-center gap-0.5 rounded-2xl border border-cream/20 px-4 py-3 text-cream transition-[border-color,background-color] duration-200 peer-checked:border-leaf peer-checked:bg-leaf/10 peer-focus-visible:ring-2 peer-focus-visible:ring-leaf peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-base peer-disabled:border-cream/10 peer-disabled:text-cream/45 peer-enabled:hover:border-cream/45">
                  <span className="text-[0.95rem] font-medium">
                    {o.label[lang]}
                    {off ? <span className="font-normal"> {t("card.outOfStockSuffix", lang)}</span> : null}
                  </span>
                  <Price amount={o.price} lang={lang} className="text-sm text-cream/70" />
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <div className="order-1"><QtyStepper value={qty} onChange={setQty} lang={lang} /></div>
        <button
          ref={addBtn}
          type="button"
          disabled={!available}
          onClick={() => option && add(product, option.key, qty, { from: addBtn.current })}
          className="order-3 inline-flex min-h-12 basis-full items-center sm:order-2 sm:basis-0 sm:min-w-[11rem] sm:flex-1 justify-center gap-2 rounded-full bg-terracotta px-8 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-cream/15 disabled:text-cream/60 disabled:hover:bg-cream/15"
        >
          {available ? <BagIcon width={20} height={20} /> : null}
          {available ? t("cart.add", lang) : t("common.outOfStock", lang)}
        </button>
        <WishlistButton productId={product.id} name={product.name} lang={lang} className="order-2 !h-12 !w-12 shrink-0 max-sm:ml-auto sm:order-3" />
      </div>

      <button
        type="button"
        onClick={() => openChat({ productId: product.id, topic: product.name })}
        className="mff-underline relative inline-flex min-h-11 items-center gap-2 self-start text-leaf transition-colors hover:text-cream"
      >
        <ChatIcon width={20} height={20} />
        {t("product.ask", lang)}
      </button>
    </div>
  );
}
