"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFocusTrap } from "@/components/useFocusTrap";
import { lockScroll, unlockScroll } from "@/motion/scrollLock";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

/**
 * Admin frame: menu on the left (a fixed column from lg up, a drawer on phones), the top bar and
 * the page to its right. The drawer traps focus, closes on Escape, on a tap outside and when the
 * route changes, locks page scroll while open, and hands focus back to the menu button.
 */
export function AdminShell({ brand, unseen, children }: { brand: string; unseen: number; children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [lastPath, setLastPath] = useState(path);

  // Close on navigation (state adjusted while rendering, the supported alternative to an effect).
  if (path !== lastPath) {
    setLastPath(path);
    if (open) setOpen(false);
  }

  useFocusTrap(panel, open, () => setOpen(false), closeBtn);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    const btn = menuBtn.current;
    return () => {
      unlockScroll();
      btn?.focus({ preventScroll: true });
    };
  }, [open]);

  // Widening the window to desktop while the drawer is open would leave a hidden modal: close it.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [open]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="hidden bg-base text-cream lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto">
        <Sidebar brand={brand} unseen={unseen} />
      </aside>

      {open && (
        <div ref={panel} role="dialog" aria-modal="true" aria-label="Admin menu" className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-base/60" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-[min(18rem,86vw)] flex-col overflow-y-auto overscroll-contain bg-base pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-cream shadow-2xl">
            <button
              ref={closeBtn}
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full text-cream focus-visible:outline-2 focus-visible:outline-leaf hover:bg-cream/10"
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <Sidebar brand={brand} unseen={unseen} label="Admin menu" onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-h-dvh min-w-0 flex-col">
        <TopBar ref={menuBtn} unseen={unseen} menuOpen={open} onMenu={() => setOpen(true)} />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-8">{children}</main>
      </div>
    </div>
  );
}
