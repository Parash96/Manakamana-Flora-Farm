"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { forwardRef } from "react";
import { logout } from "../actions";

const TITLES: [string, string][] = [
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
  ["/admin/leads", "Leads"],
  ["/admin/settings", "Settings"],
  ["/admin", "Dashboard"],
];

/** Section title for a path, and whether the path is a section root (it owns the page's h1). */
export function titleFor(path: string): { title: string; root: boolean } {
  const hit = TITLES.find(([href]) => path === href || path.startsWith(`${href}/`));
  return { title: hit?.[1] ?? "Admin", root: !!hit && path === hit[0] };
}

const bar = "inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base";
const hover = "hover:bg-base/5";

/** Top navigation bar: phone menu button, page title, unseen-orders badge, shop link, log out. */
export const TopBar = forwardRef<HTMLButtonElement, { unseen: number; menuOpen: boolean; onMenu: () => void }>(function TopBar(
  { unseen, menuOpen, onMenu },
  menuRef,
) {
  const { title, root } = titleFor(usePathname());
  const Title = root ? "h1" : "p";
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-base/10 bg-white/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-5 lg:px-8" style={{ minHeight: "3.5rem" }}>
      <button
        ref={menuRef}
        type="button"
        onClick={onMenu}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-haspopup="dialog"
        className={`${bar} ${hover} -ml-2 size-11 !px-0 lg:hidden`}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <Title className="min-w-0 flex-1 truncate font-heading text-xl font-semibold text-base">{title}</Title>
      <Link href="/admin/orders" className={`${bar} ${hover} gap-2`} aria-label={unseen > 0 ? `${unseen} unseen orders` : "Orders"}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7zM10 19a2 2 0 004 0" />
        </svg>
        {unseen > 0 && (
          <span data-testid="topbar-unseen" className="min-w-6 rounded-full bg-terracotta px-2 py-0.5 text-center text-xs font-bold text-base">
            {unseen > 99 ? "99+" : unseen}
          </span>
        )}
      </Link>
      <a href="/" target="_blank" rel="noopener noreferrer" className={`${bar} ${hover} hidden sm:inline-flex`}>
        View shop
      </a>
      <form action={logout}>
        <button type="submit" className={`${bar} ${hover} underline underline-offset-4`}>
          Log out
        </button>
      </form>
    </header>
  );
});
