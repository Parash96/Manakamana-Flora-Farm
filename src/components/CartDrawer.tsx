"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useCart } from "@/cart/useCart";
import type { RepriceNotice } from "@/cart/reprice";
import type { CatalogEntry } from "@/shop/catalog";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { formatNumber } from "@/i18n/formatNumber";
import { getLenis } from "@/motion/lenisRef";
import { Magnetic } from "@/motion/Magnetic";
import { useFocusTrap } from "./useFocusTrap";
import { Price } from "./Price";
import { ArrowRight, CloseIcon, LeafPlaceholder, MinusIcon, PlusIcon, TrashIcon } from "./icons";

export const thumb = (url: string | null) => (url ? url.replace(/-(960|1600)\.webp$/, "-480.webp") : null);

export function noticeText(n: RepriceNotice, catalog: Map<string, CatalogEntry>, lang: Lang): string {
  const p = catalog.get(n.productId);
  const name = p ? (lang === "ne" ? p.localName : p.name) : "";
  const option = p?.options.find((o) => o.key === n.optionKey)?.label[lang] ?? n.optionKey;
  if (n.kind === "price") return t("cart.noticePrice", lang, { name });
  if (n.kind === "out-of-stock" && p) return t("cart.noticeOut", lang, { name, option });
  return t("cart.noticeRemoved", lang);
}

/** Slide-out cart: a modal dialog with its own scroll (data-lenis-prevent), focus trap and Escape. */
export function CartDrawer({ lang }: { lang: Lang }) {
  const { lines, isOpen, close, setQty, remove, subtotal, count, notices, catalog } = useCart();
  const root = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useFocusTrap(root, isOpen, close, closeBtn);

  useEffect(() => {
    if (!isOpen) return;
    const html = document.documentElement;
    html.classList.add("mff-lock");
    getLenis()?.stop();
    return () => {
      html.classList.remove("mff-lock");
      getLenis()?.start();
    };
  }, [isOpen]);

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mff-cart-title"
      aria-hidden={!isOpen}
      inert={!isOpen}
      data-open={isOpen}
      className="mff-drawer fixed inset-0 z-[80]"
    >
      <div className="mff-drawer-backdrop absolute inset-0 bg-[#050a07]/60 backdrop-blur-[2px]" onClick={close} aria-hidden="true" />
      <aside
        data-lenis-prevent
        className="mff-drawer-panel absolute top-0 right-0 flex h-dvh w-full max-w-[28rem] flex-col overscroll-contain bg-[#132219] text-cream shadow-[-30px_0_80px_-30px_rgba(0,0,0,0.8)]"
      >
        <div className="flex items-center justify-between border-b border-cream/10 px-5 py-4">
          <h2 className="font-heading text-2xl">
            <span id="mff-cart-title">{t("cart.title", lang)}</span>
            {count > 0 ? <span className="ml-2 align-middle font-sans text-sm text-cream/60">{count === 1 ? t("cart.oneItem", lang) : t("common.itemsCount", lang, { n: formatNumber(count, lang) })}</span> : null}
          </h2>
          <button
            ref={closeBtn}
            type="button"
            onClick={close}
            aria-label={t("cart.close", lang)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream/10"
          >
            <CloseIcon width={22} height={22} />
          </button>
        </div>

        {notices.length > 0 ? (
          <ul role="status" className="mx-5 mt-4 space-y-1 rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-3 text-sm text-cream">
            {notices.map((n) => (
              <li key={`${n.productId}:${n.optionKey}:${n.kind}`}>{noticeText(n, catalog, lang)}</li>
            ))}
          </ul>
        ) : null}

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4" data-lenis-prevent>
          {lines.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <LeafPlaceholder className="h-14 w-14 text-leaf/70" />
              <p className="text-cream/80">{t("cart.empty", lang)}</p>
              <Link href={localePath(lang, "/shop")} onClick={close} className="mff-underline relative text-leaf">
                {t("cart.continue", lang)}
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-cream/10">
              {lines.map((l) => {
                const p = catalog.get(l.productId);
                const name = p ? (lang === "ne" ? p.localName : p.name) : l.slug;
                const other = p ? (lang === "ne" ? p.name : p.localName) : "";
                const optLabel = p?.options.find((o) => o.key === l.optionKey)?.label[lang] ?? l.optionKey;
                const src = thumb(p?.image ?? null);
                const plainName = p?.name ?? l.slug;
                return (
                  <li key={`${l.productId}:${l.optionKey}`} className="flex gap-4 py-4">
                    <Link
                      href={localePath(lang, `/plants/${l.slug}`)}
                      onClick={close}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cream"
                    >
                      {src ? <img src={src} alt="" width={80} height={80} loading="lazy" className="h-full w-full object-cover" /> : null}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link href={localePath(lang, `/plants/${l.slug}`)} onClick={close} className="block font-heading text-[1.05rem] leading-snug hover:text-leaf">
                            {name}
                          </Link>
                          {other ? <p className="text-xs text-cream/60">{other}</p> : null}
                          <p className="mt-0.5 text-sm text-cream/75">{optLabel}</p>
                        </div>
                        <Price amount={l.unitPrice * l.qty} lang={lang} className="shrink-0 text-[0.95rem] font-semibold" />
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-full border border-cream/15">
                          <button
                            type="button"
                            onClick={() => setQty(l.productId, l.optionKey, l.qty - 1)}
                            disabled={l.qty <= 1}
                            aria-label={t("cart.decrease", lang, { name: plainName })}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream/10 disabled:opacity-40"
                          >
                            <MinusIcon width={16} height={16} />
                          </button>
                          <span className="min-w-6 text-center text-sm tabular-nums" aria-label={t("cart.quantity", lang)}>
                            {formatNumber(l.qty, lang)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQty(l.productId, l.optionKey, l.qty + 1)}
                            disabled={l.qty >= 99}
                            aria-label={t("cart.increase", lang, { name: plainName })}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream/10 disabled:opacity-40"
                          >
                            <PlusIcon width={16} height={16} />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(l.productId, l.optionKey)}
                          aria-label={t("cart.removeItem", lang, { name: plainName })}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream/70 hover:bg-cream/10 hover:text-terracotta"
                        >
                          <TrashIcon width={18} height={18} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {lines.length > 0 ? (
          <div className="border-t border-cream/10 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="flex items-baseline justify-between">
              <span className="text-cream/80">{t("cart.subtotal", lang)}</span>
              <Price amount={subtotal} lang={lang} className="font-heading text-2xl" />
            </div>
            <p className="mt-1.5 text-sm text-cream/70">{t("cart.delivery", lang)}</p>
            <Magnetic className="mt-4 block">
              <Link
                href={localePath(lang, "/checkout")}
                onClick={close}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-terracotta px-6 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.98]"
              >
                {t("cart.checkout", lang)}
                <ArrowRight width={18} height={18} />
              </Link>
            </Magnetic>
            <Link
              href={localePath(lang, "/cart")}
              onClick={close}
              className="mt-2 flex min-h-11 w-full items-center justify-center text-sm text-cream/80 hover:text-leaf"
            >
              {t("cart.view", lang)}
            </Link>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
