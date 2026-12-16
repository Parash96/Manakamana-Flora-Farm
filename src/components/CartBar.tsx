"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/cart/useCart";
import { BAR_MIN_KEY, isCartPage, readFlag, writeFlag } from "@/cart/cartBar";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { formatNumber } from "@/i18n/formatNumber";
import { formatNpr } from "@/lib/money";
import { CART_BUMP_EVENT } from "@/motion/flyToCart";
import { ArrowRight, BagIcon, ChevronDown } from "./icons";

/** How long "+ Rose added" stays on the bar. */
const ADDED_MS = 4000;

/**
 * Floating cart summary, top right under the header (full width under it on phones). Shows the
 * item count and total with Checkout and View cart (which reopens the drawer to edit or remove).
 * It appears once the cart has items and the drawer is closed, updates live (pulse + "+ Rose
 * added") on every change, and hides on /cart and /checkout and while the drawer is open. It can
 * be minimised to a pill (remembered for the session) but not closed. Updates are announced
 * through a polite live region; nothing traps focus.
 */
export function CartBar({ lang }: { lang: Lang }) {
  const { count, subtotal, isOpen, open, ready, lastAdded, catalog } = useCart();
  const pathname = usePathname();
  const [min, setMin] = useState(false);
  const [recent, setRecent] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);

  useEffect(() => setMin(readFlag(BAR_MIN_KEY)), []);

  // "+ Rose added" for a few seconds after each add.
  useEffect(() => {
    if (!lastAdded) return;
    const p = catalog.get(lastAdded.productId);
    setRecent(p ? (lang === "ne" ? p.localName : p.name) : null);
    const id = window.setTimeout(() => setRecent(null), ADDED_MS);
    return () => window.clearTimeout(id);
  }, [lastAdded, catalog, lang]);

  // Pulse when the fly-to-cart seed lands (or right away under reduced motion).
  useEffect(() => {
    const onBump = () => {
      const el = root.current;
      if (!el) return;
      el.classList.remove("mff-cartbar-pulse");
      void el.offsetWidth;
      el.classList.add("mff-cartbar-pulse");
    };
    window.addEventListener(CART_BUMP_EVENT, onBump);
    return () => window.removeEventListener(CART_BUMP_EVENT, onBump);
  }, []);

  const items = count === 1 ? t("cart.oneItem", lang) : t("common.itemsCount", lang, { n: formatNumber(count, lang) });
  const total = formatNpr(subtotal, lang);
  const shown = ready && count > 0 && !isCartPage(pathname);
  const setMinimised = (on: boolean) => {
    setMin(on);
    writeFlag(BAR_MIN_KEY, on);
  };
  const live = recent ? `${t("cartBar.added", lang, { name: recent })} ${items}, ${total}` : "";

  return (
    <>
      <p role="status" aria-live="polite" data-testid="cart-live" className="sr-only">
        {shown ? live : ""}
      </p>
      {shown ? (
        <section
          ref={root}
          aria-label={t("cartBar.label", lang)}
          hidden={isOpen}
          data-cart-target="bar"
          data-min={min ? "1" : "0"}
          className="mff-cartbar fixed z-[45] text-cream"
        >
          {min ? (
            <button
              type="button"
              onClick={() => setMinimised(false)}
              aria-label={t("cartBar.expand", lang, { items, total })}
              className="mff-cartbar-pill inline-flex min-h-11 items-center gap-2.5 rounded-full border border-cream/15 bg-[#132219]/95 py-1.5 pr-4 pl-1.5 text-sm font-semibold shadow-[0_18px_40px_-16px_rgba(0,0,0,0.8)] backdrop-blur-md transition-transform duration-200 hover:scale-[1.03] active:scale-95"
            >
              <span className="relative grid h-8 w-8 place-items-center rounded-full bg-terracotta text-base">
                <BagIcon width={16} height={16} />
              </span>
              <span className="tabular-nums">{formatNumber(count, lang)}</span>
              <span aria-hidden="true" className="text-cream/40">
                ·
              </span>
              <span className="tabular-nums">{total}</span>
              <ChevronDown width={16} height={16} className="text-cream/70" />
            </button>
          ) : (
            <div className="mff-cartbar-card rounded-2xl border border-cream/12 bg-[#132219]/95 px-3 py-2.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md md:p-4">
              <div className="flex items-center gap-2 md:gap-3">
                <span className="relative hidden h-10 w-10 shrink-0 place-items-center rounded-full bg-terracotta/15 text-terracotta md:grid">
                  <BagIcon width={20} height={20} />
                </span>
                <div className="mr-auto shrink-0 leading-tight whitespace-nowrap">
                  <p className="text-xs text-cream/75 md:text-sm">{items}</p>
                  <p className="font-heading text-[1.05rem] text-cream tabular-nums md:text-xl">{total}</p>
                </div>
                <div className="mff-cartbar-actions flex items-center gap-1.5 md:gap-2">
                  <button
                    type="button"
                    onClick={open}
                    className="relative inline-flex min-h-10 items-center rounded-full border after:absolute after:inset-x-0 after:-inset-y-0.5 after:rounded-full after:content-[''] border border-cream/20 px-3 text-[0.8rem] font-medium whitespace-nowrap md:px-4 md:text-sm transition-colors duration-200 hover:border-leaf hover:text-leaf md:px-4"
                  >
                    {t("cartBar.view", lang)}
                  </button>
                  <Link
                    href={localePath(lang, "/checkout")}
                    className="relative inline-flex min-h-10 items-center gap-1.5 rounded-full after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] bg-terracotta px-3 text-[0.8rem] font-semibold whitespace-nowrap text-base transition-colors duration-200 hover:bg-[#d6825a] md:px-4 md:text-sm"
                  >
                    {t("cart.checkout", lang)}
                    <ArrowRight width={15} height={15} className="max-md:hidden" />
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => setMinimised(true)}
                  aria-label={t("cartBar.minimise", lang)}
                  className="relative -mr-1 inline-flex h-10 w-8 shrink-0 after:absolute after:-inset-x-1.5 after:-inset-y-0.5 after:content-[''] items-center justify-center rounded-full text-cream/60 hover:bg-cream/10 hover:text-cream"
                >
                  <ChevronDown width={18} height={18} className="rotate-180" />
                </button>
              </div>
              {recent ? (
                <p key={lastAdded?.at} aria-hidden="true" className="mff-cartbar-added mt-1.5 truncate text-xs text-leaf md:mt-2 md:text-sm">
                  {t("cartBar.added", lang, { name: recent })}
                </p>
              ) : null}
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
