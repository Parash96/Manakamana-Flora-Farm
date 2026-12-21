"use client";

import Link from "next/link";
import { AccountMenuItem } from "./AccountLink";
import { useEffect, useRef } from "react";
import { CATEGORIES } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import type { SearchIndex } from "@/search/index";
import { lockScroll, unlockScroll } from "@/motion/scrollLock";
import { SearchBox } from "./SearchBox";
import { LangToggle } from "./LangToggle";
import { useFocusTrap } from "./useFocusTrap";
import { CloseIcon } from "./icons";
import { Logo } from "./Logo";

/** Full-screen menu for phones and tablets: a modal dialog with a focus trap and Escape. */
export function MobileMenu({ lang, searchIndex, onClose }: { lang: Lang; searchIndex: SearchIndex; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useFocusTrap(panel, true, onClose, closeBtn);

  useEffect(() => {
    lockScroll();
    return unlockScroll;
  }, []);

  const big = "mff-menu-item block py-2 font-heading text-[2rem] leading-tight text-cream transition-colors duration-200 hover:text-leaf";

  return (
    <div
      ref={panel}
      id="mff-mobile-menu"
      role="dialog"
      aria-modal="true"
      aria-label={t("nav.menu", lang)}
      data-lenis-prevent
      className="mff-menu fixed inset-0 z-[70] flex flex-col overflow-y-auto overscroll-contain bg-base lg:hidden"
    >
      <div className="flex h-16 shrink-0 items-center justify-between px-5 md:h-[4.75rem] md:px-8">
        <Link href={localePath(lang, "/")} onClick={onClose} aria-label="Plant House Manakamana Nursery">
          <Logo lang={lang} />
        </Link>
        <button
          ref={closeBtn}
          type="button"
          onClick={onClose}
          aria-label={t("nav.closeMenu", lang)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream hover:bg-cream/10"
        >
          <CloseIcon width={24} height={24} />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-8 px-5 pt-4 pb-10 md:px-8">
        <SearchBox lang={lang} index={searchIndex} onNavigate={onClose} />
        <nav aria-label={t("nav.menu", lang)}>
          <ul>
            <li>
              <Link href={localePath(lang, "/shop")} onClick={onClose} className={big}>
                {t("nav.shop", lang)}
              </Link>
            </li>
            <li>
              <Link href={localePath(lang, "/about")} onClick={onClose} className={big}>
                {t("nav.about", lang)}
              </Link>
            </li>
            <li>
              <Link href={localePath(lang, "/contact")} onClick={onClose} className={big}>
                {t("nav.contact", lang)}
              </Link>
            </li>
            <li>
              <Link href={localePath(lang, "/wishlist")} onClick={onClose} className={big}>
                {t("nav.wishlist", lang)}
              </Link>
            </li>
            <li>
              <AccountMenuItem lang={lang} onClose={onClose} className={big} />
            </li>
          </ul>
          <p className="mt-8 text-xs font-medium tracking-[0.2em] text-leaf uppercase tracking-ne-safe">{t("nav.categories", lang)}</p>
          <ul className="mt-2 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {CATEGORIES.map((c) => (
              <li key={c}>
                <Link
                  href={localePath(lang, `/shop/${c}`)}
                  onClick={onClose}
                  className="mff-menu-item flex min-h-12 items-center border-b border-cream/10 text-lg text-cream/90 hover:text-leaf"
                >
                  {t(`cat.${c}`, lang)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto">
          <LangToggle lang={lang} />
        </div>
      </div>
    </div>
  );
}
