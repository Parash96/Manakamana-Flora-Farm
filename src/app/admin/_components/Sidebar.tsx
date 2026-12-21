"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/admin", label: "Dashboard", d: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { href: "/admin/orders", label: "Orders", d: "M6 6h15l-2 9H8L6 6zm0 0L5 3H2M9 20h.01M18 20h.01", badge: true },
  { href: "/admin/products", label: "Products", d: "M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2-5-6-5 0 3 2 5 6 5z" },
  { href: "/admin/customers", label: "Customers", d: "M16 20v-1.5a3.5 3.5 0 00-3.5-3.5h-3A3.5 3.5 0 006 18.5V20M11 12a3 3 0 100-6 3 3 0 000 6zM18 9v6M21 12h-6" },
  { href: "/admin/leads", label: "Leads", d: "M4 5h16v11H9l-5 4V5z" },
  { href: "/admin/settings", label: "Settings", d: "M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.500 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L7.500 19l-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.500-1.500 2 .5 1-3-2-1v-2z" },
] as const;

export function isActive(path: string, href: string): boolean {
  return href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
}

/** The menu: brand, then one link per admin section (active one marked, unseen-order badge on Orders). */
export function Sidebar({ brand, unseen, label = "Admin", onNavigate }: { brand: string; unseen: number; label?: string; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <div className="flex h-full flex-col gap-6 px-3 py-5">
      <p className="px-3 font-heading text-xl leading-tight font-semibold text-cream">{brand}</p>
      <nav aria-label={label}>
        <ul className="space-y-1">
          {NAV.map((n) => {
            const active = isActive(path, n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf ${
                    active ? "bg-cream/12 text-cream" : "text-cream/75 hover:bg-cream/8 hover:text-cream"
                  }`}
                >
                  {active && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-full bg-leaf" />}
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
                    <path d={n.d} />
                  </svg>
                  <span className="flex-1">{n.label}</span>
                  {"badge" in n && unseen > 0 && (
                    <span
                      data-testid="unseen-badge"
                      aria-label={`${unseen} unseen order${unseen === 1 ? "" : "s"}`}
                      className="min-w-6 rounded-full bg-terracotta px-2 py-0.5 text-center text-xs font-bold text-base"
                    >
                      {unseen > 99 ? "99+" : unseen}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
