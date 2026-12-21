"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { formatNumber } from "@/i18n/formatNumber";
import type { SearchIndex } from "@/search/index";
import { useWishlist } from "@/wishlist/useWishlist";
import { Logo } from "./Logo";
import { SearchBox } from "./SearchBox";
import { CartBadge } from "./CartBadge";
import { AccountLink } from "./AccountLink";
import { LangToggle } from "./LangToggle";
import { MobileMenu } from "./MobileMenu";
import { ChevronDown, HeartIcon, MenuIcon } from "./icons";

const linkCls =
  "mff-underline relative inline-flex min-h-11 items-center px-1 text-[0.95rem] font-medium text-cream/85 transition-colors duration-200 hover:text-cream";

function CategoriesMenu({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={wrap}
      className="relative"
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="mff-cat-menu"
        onClick={() => setOpen((o) => !o)}
        className={`${linkCls} gap-1`}
      >
        {t("nav.categories", lang)}
        <ChevronDown width={16} height={16} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <ul
        id="mff-cat-menu"
        hidden={!open}
        className="absolute top-[calc(100%+0.75rem)] left-1/2 z-50 w-64 -translate-x-1/2 rounded-2xl border border-cream/10 bg-[#16261c] p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]"
      >
        {CATEGORIES.map((c) => (
          <li key={c}>
            <Link
              href={localePath(lang, `/shop/${c}`)}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 text-[0.95rem] text-cream/90 transition-colors duration-200 hover:bg-cream/10 hover:text-cream"
            >
              {t(`cat.${c}`, lang)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Site header: skip link, logo, nav, search, wishlist count, cart badge, language, mobile menu. */
export function Header({ lang, searchIndex }: { lang: Lang; searchIndex: SearchIndex }) {
  const { count: saved } = useWishlist();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  const closeMenu = () => {
    setMenuOpen(false);
    menuButton.current?.focus({ preventScroll: true });
  };

  // The mobile menu is lg:hidden; close it if the viewport grows past that (iPad rotation, window resize).
  useEffect(() => {
    if (!menuOpen) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMenuOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [menuOpen]);

  return (
    <>
      <a
        href="#main"
        className="fixed top-3 left-3 z-[100] -translate-y-24 rounded-full bg-leaf px-5 py-3 text-sm font-semibold text-base transition-transform duration-200 focus:translate-y-0"
      >
        {t("a11y.skip", lang)}
      </a>
      <header className="sticky top-0 z-40 border-b border-cream/[0.07] bg-base/80 backdrop-blur-md supports-[backdrop-filter]:bg-base/65">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-3 px-4 min-[360px]:px-5 md:h-[4.75rem] md:px-8 lg:gap-6">
          <Link href={localePath(lang, "/")} className="shrink-0 rounded-lg" aria-label="Plant House Manakamana Nursery">
            <Logo lang={lang} />
          </Link>

          <nav aria-label={t("nav.main", lang)} className="ml-4 hidden items-center gap-5 lg:flex">
            <Link href={localePath(lang, "/shop")} className={linkCls}>
              {t("nav.shop", lang)}
            </Link>
            <CategoriesMenu lang={lang} />
            <Link href={localePath(lang, "/about")} className={linkCls}>
              {t("nav.about", lang)}
            </Link>
            <Link href={localePath(lang, "/contact")} className={linkCls}>
              {t("nav.contact", lang)}
            </Link>
          </nav>

          <SearchBox lang={lang} index={searchIndex} className="ml-auto hidden w-full max-w-xs md:block xl:max-w-sm" />

          <div className="ml-auto flex items-center gap-1 md:ml-0 md:gap-2">
            <LangToggle lang={lang} className="hidden md:inline-flex" />
            <Link
              href={localePath(lang, "/wishlist")}
              aria-label={t("nav.wishlistCount", lang, { n: saved })}
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition-colors duration-200 hover:bg-cream/10"
            >
              <HeartIcon width={22} height={22} />
              {saved > 0 ? (
                <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-leaf px-1 text-[0.7rem] leading-none font-semibold text-base tabular-nums">
                  {formatNumber(saved, lang)}
                </span>
              ) : null}
            </Link>
            <AccountLink lang={lang} />
            <CartBadge lang={lang} />
            <button
              ref={menuButton}
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mff-mobile-menu"
              aria-label={t("nav.menu", lang)}
              onClick={() => setMenuOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition-colors duration-200 hover:bg-cream/10 lg:hidden"
            >
              <MenuIcon width={24} height={24} />
            </button>
          </div>
        </div>
      </header>
      {menuOpen ? <MobileMenu lang={lang} searchIndex={searchIndex} onClose={closeMenu} /> : null}
    </>
  );
}
