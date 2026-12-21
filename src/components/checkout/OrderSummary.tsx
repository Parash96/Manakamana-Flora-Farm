"use client";

import type { CartLine } from "@/cart/cartStore";
import type { RepriceNotice } from "@/cart/reprice";
import type { CatalogEntry } from "@/shop/catalog";
import { t, type Lang } from "@/i18n/t";
import { formatNumber } from "@/i18n/formatNumber";
import { Price } from "../Price";
import { noticeText, thumb } from "../CartDrawer";

export function lineInfo(l: Pick<CartLine, "productId" | "slug" | "optionKey">, catalog: Map<string, CatalogEntry>, lang: Lang) {
  const p = catalog.get(l.productId);
  return {
    name: p ? (lang === "ne" ? p.localName : p.name) : l.slug,
    plainName: p?.name ?? l.slug,
    optionLabel: p?.options.find((o) => o.key === l.optionKey)?.label[lang] ?? l.optionKey,
    src: thumb(p?.image ?? null),
  };
}

/** Totals block shared by the cart page and checkout. Delivery is never a number (D7). */
export function Totals({ subtotal, lang, delivery }: { subtotal: number; lang: Lang; delivery?: { fee: number } | null }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-cream/80">
        <span>{t("cart.subtotal", lang)}</span>
        <Price amount={subtotal} lang={lang} />
      </div>
      {delivery ? (
        <div className="mt-2 flex items-baseline justify-between text-cream/80">
          <span>{t("delivery.charge", lang)}</span>
          <Price amount={delivery.fee} lang={lang} />
        </div>
      ) : (
        <p className="mt-2 text-sm text-cream/70">{t("cart.delivery", lang)}</p>
      )}
      <div className="mt-4 flex items-baseline justify-between border-t border-cream/15 pt-4">
        <span className="font-semibold">{delivery ? t("cart.total", lang) : t("cart.totalPlants", lang)}</span>
        <Price amount={subtotal + (delivery?.fee ?? 0)} lang={lang} className="font-heading text-3xl" />
      </div>
    </div>
  );
}

/** Read-only order lines with totals. After a 409, notices sit under the line they are about. */
export function OrderSummary({
  lines,
  removed = [],
  notices = [],
  catalog,
  subtotal,
  lang,
  delivery,
}: {
  lines: CartLine[];
  removed?: CartLine[];
  notices?: RepriceNotice[];
  catalog: Map<string, CatalogEntry>;
  subtotal: number;
  lang: Lang;
  delivery?: { fee: number } | null;
}) {
  const noteFor = (l: CartLine) => notices.find((n) => n.productId === l.productId && n.optionKey === l.optionKey);
  return (
    <section aria-labelledby="mff-summary-title" className="rounded-[1.5rem] border border-cream/15 bg-cream/[0.04] p-5 md:p-6">
      <h2 id="mff-summary-title" className="font-heading text-2xl">
        {t("checkout.summary", lang)}
      </h2>
      <ul className="mt-4 divide-y divide-cream/10">
        {lines.map((l) => {
          const info = lineInfo(l, catalog, lang);
          const note = noteFor(l);
          return (
            <li key={`${l.productId}:${l.optionKey}`} className="flex gap-3 py-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-cream">
                {info.src ? <img src={info.src} alt="" width={56} height={56} loading="lazy" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 leading-snug">
                    <span className="font-medium">{info.name}</span>
                    <span className="block text-sm text-cream/70">
                      {info.optionLabel} × {formatNumber(l.qty, lang)}
                    </span>
                  </p>
                  <Price amount={l.unitPrice * l.qty} lang={lang} className="shrink-0 text-[0.95rem] font-semibold" />
                </div>
                {note ? <p className="mt-1 text-sm text-terracotta">{noticeText(note, catalog, lang)}</p> : null}
              </div>
            </li>
          );
        })}
        {removed.map((l) => {
          const info = lineInfo(l, catalog, lang);
          const note = noteFor(l);
          return (
            <li key={`removed:${l.productId}:${l.optionKey}`} className="py-3">
              <p className="text-cream/50 line-through">
                {info.name} ({info.optionLabel}) × {formatNumber(l.qty, lang)}
              </p>
              <p className="mt-1 text-sm text-terracotta">{note ? noticeText(note, catalog, lang) : t("checkout.unavailable", lang)}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-4">
        <Totals subtotal={subtotal} lang={lang} delivery={delivery} />
      </div>
    </section>
  );
}
