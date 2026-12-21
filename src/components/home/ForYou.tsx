"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AccentLast } from "@/components/Accent";
import { ProductCard } from "@/components/ProductCard";
import { useAccountHint } from "@/components/AccountLink";
import { t, type Lang } from "@/i18n/t";
import type { CardProduct } from "@/shop/cardProduct";

type Data = { pickedForYou: CardProduct[]; buyAgain: CardProduct[] };

/** Cards in the scroller: about two and a bit on a phone, fixed width from sm up. */
const SCROLLER_SIZES = "(min-width: 768px) 16rem, (min-width: 640px) 15rem, 46vw";

function Row({ title, label, products, lang }: { title: string; label: string; products: CardProduct[]; lang: Lang }) {
  const id = useId();
  if (products.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mx-auto max-w-[90rem] px-5 pt-24 md:px-8 md:pt-32">
      <h2 id={id} className="display text-display-2 mb-10 text-cream md:mb-14">
        <AccentLast text={title} lang={lang} />
      </h2>
      <ul
        aria-label={label}
        className="-mx-5 flex scroll-px-5 snap-x gap-3 overflow-x-auto overscroll-x-contain px-5 pb-2 [scrollbar-width:none] sm:gap-5 md:-mx-8 md:scroll-px-8 md:px-8 [&::-webkit-scrollbar]:hidden"
      >
        {products.map((p) => (
          <li key={p.id} className="w-[46vw] shrink-0 snap-start sm:w-60 md:w-64">
            <ProductCard product={p} lang={lang} sizes={SCROLLER_SIZES} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Personalised rows for returning customers, placed right above Featured. A pure client leaf so the home page stays
 * static: it only asks the API when the harmless `mff_acct` hint cookie is there, and quietly renders nothing on
 * 204, 401, errors, or when there is nothing to show. The rows are only inserted while this spot is still below
 * the viewport, so nothing ever lands above where the visitor is reading.
 */
export function ForYou({ lang }: { lang: Lang }) {
  const hinted = useAccountHint();
  const anchor = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!hinted) return;
    const ctl = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/account/recommendations", { credentials: "same-origin", cache: "no-store", signal: ctl.signal });
        if (res.status === 204 || !res.ok) return;
        const json = (await res.json()) as Partial<Data>;
        const next = { pickedForYou: json.pickedForYou ?? [], buyAgain: json.buyAgain ?? [] };
        const top = anchor.current?.getBoundingClientRect().top;
        if (top == null || top <= window.innerHeight) return; // already on screen or scrolled past: skip this visit
        if (next.pickedForYou.length + next.buyAgain.length > 0) setData(next);
      } catch {
        /* a hint only: stay quiet */
      }
    })();
    return () => ctl.abort();
  }, [hinted]);

  return (
    <>
      <div ref={anchor} aria-hidden="true" className="h-0" />
      {data ? (
        <>
          <Row title={t("home.pickedForYou", lang)} label={t("home.pickedForYou", lang)} products={data.pickedForYou} lang={lang} />
          <Row title={t("home.buyAgain", lang)} label={t("home.buyAgain", lang)} products={data.buyAgain} lang={lang} />
        </>
      ) : null}
    </>
  );
}
