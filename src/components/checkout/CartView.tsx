"use client";

import Link from "next/link";
import { useCart } from "@/cart/useCart";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { Magnetic } from "@/motion/Magnetic";
import { Price } from "../Price";
import { QtyStepper } from "../QtyStepper";
import { noticeText } from "../CartDrawer";
import { ArrowRight, ChevronDown, CloseIcon, LeafPlaceholder, TrashIcon } from "../icons";
import { Totals, lineInfo } from "./OrderSummary";

/** The full cart page: change size or quantity, remove, see re-price notices, then check out. */
export function CartView({ lang }: { lang: Lang }) {
  const { lines, ready, catalog, notices, dismissNotices, setQty, setOption, remove, subtotal } = useCart();

  if (!ready) return <div className="min-h-64" aria-busy="true" />;

  const noticeList =
    notices.length > 0 ? (
      <div role="status" className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-3 text-sm">
        <div>
          <p className="font-semibold">{t("cart.noticesTitle", lang)}</p>
          <ul className="mt-1 space-y-1">
            {notices.map((n) => (
              <li key={`${n.productId}:${n.optionKey}:${n.kind}`}>{noticeText(n, catalog, lang)}</li>
            ))}
          </ul>
        </div>
        <button type="button" onClick={dismissNotices} aria-label={t("common.close", lang)} className="-mt-1 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-cream/10">
          <CloseIcon width={18} height={18} />
        </button>
      </div>
    ) : null;

  if (lines.length === 0) {
    return (
      <>
        {noticeList}
        <div className="flex flex-col items-center gap-5 rounded-[1.5rem] border border-cream/15 px-6 py-16 text-center">
          <LeafPlaceholder className="h-14 w-14 text-leaf/70" />
          <p className="max-w-md text-lg text-cream/80">{t("cart.empty", lang)}</p>
          <Link href={localePath(lang, "/shop")} className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a]">
            {t("common.shopPlants", lang)}
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      {noticeList}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-12">
        <ul className="divide-y divide-cream/10 border-y border-cream/10">
          {lines.map((l) => {
            const p = catalog.get(l.productId);
            const info = lineInfo(l, catalog, lang);
            const other = p ? (lang === "ne" ? p.name : p.localName) : "";
            return (
              <li key={`${l.productId}:${l.optionKey}`} className="flex gap-4 py-5 md:gap-6">
                <Link href={localePath(lang, `/plants/${l.slug}`)} tabIndex={-1} aria-hidden="true" className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-cream md:h-32 md:w-32">
                  {info.src ? <img src={info.src} alt="" width={128} height={128} loading="lazy" className="h-full w-full object-cover" /> : null}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={localePath(lang, `/plants/${l.slug}`)} className="block font-heading text-xl leading-snug hover:text-leaf">
                        {info.name}
                      </Link>
                      {other ? <p className="text-sm text-cream/60">{other}</p> : null}
                    </div>
                    <Price amount={l.unitPrice * l.qty} lang={lang} className="shrink-0 text-lg font-semibold" />
                  </div>
                  <div className="relative max-w-[16rem]">
                    <select
                      aria-label={`${t("opt.choose", lang)}: ${info.name}`}
                      value={l.optionKey}
                      onChange={(e) => setOption(l.productId, l.optionKey, e.target.value)}
                      className="h-11 w-full cursor-pointer appearance-none truncate rounded-full border border-cream/25 bg-transparent pr-9 pl-4 text-[16px] lg:text-sm text-cream outline-none hover:border-cream/50 focus-visible:border-leaf"
                    >
                      {(p?.options ?? []).map((o) => (
                        <option key={o.key} value={o.key} disabled={!o.inStock && o.key !== l.optionKey} className="bg-base text-cream">
                          {o.label[lang]}
                          {o.inStock ? "" : ` ${t("card.outOfStockSuffix", lang)}`}
                        </option>
                      ))}
                      {!p || !p.options.some((o) => o.key === l.optionKey) ? (
                        <option value={l.optionKey} disabled className="bg-base text-cream">{t("cart.sizeGone", lang)}</option>
                      ) : null}
                    </select>
                    <ChevronDown width={16} height={16} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-cream/70" />
                  </div>
                  <div className="flex items-center justify-between">
                    <QtyStepper value={l.qty} lang={lang} name={info.plainName} onChange={(n) => setQty(l.productId, l.optionKey, n)} />
                    <button
                      type="button"
                      onClick={() => remove(l.productId, l.optionKey)}
                      aria-label={t("cart.removeItem", lang, { name: info.plainName })}
                      className="inline-flex h-12 w-12 items-center justify-center rounded-full text-cream/70 transition-colors hover:bg-cream/10 hover:text-terracotta"
                    >
                      <TrashIcon width={20} height={20} />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="rounded-[1.5rem] border border-cream/15 bg-cream/[0.04] p-5 md:p-6 lg:sticky lg:top-28">
          <Totals subtotal={subtotal} lang={lang} />
          <Magnetic className="mt-5 block">
            <Link
              href={localePath(lang, "/checkout")}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-terracotta px-6 font-semibold text-base transition-[transform,background-color] duration-200 hover:bg-[#d6825a] active:scale-[0.98]"
            >
              {t("cart.checkout", lang)}
              <ArrowRight width={18} height={18} />
            </Link>
          </Magnetic>
          <Link href={localePath(lang, "/shop")} className="mt-2 flex min-h-11 items-center justify-center text-sm text-cream/80 hover:text-leaf">
            {t("cart.continue", lang)}
          </Link>
        </aside>
      </div>
    </>
  );
}
