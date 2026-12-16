import { getLenis } from "./lenisRef";

/**
 * Shared, ref-counted page scroll lock (drawer, menu, zoom). Locking hides the root scrollbar. The
 * batch-1 `scrollbar-gutter: stable` on html normally keeps the layout still (note clientWidth
 * still jumps in Chromium, so it is NOT a valid measure). Where an engine ignores the gutter the
 * body's real width change is measured and compensated with body padding, and the same amount is
 * published as --mff-sbw for right-anchored fixed elements (cart bar, chat). All of it is 0 with
 * overlay scrollbars (macOS, phones) or when the gutter works, so nothing changes there.
 */
let locks = 0;
let savedPadding = "";
let padded = false;

export function lockScroll(): void {
  locks += 1;
  if (locks > 1) return;
  const root = document.documentElement;
  const body = document.body;
  const before = body.getBoundingClientRect().width;
  root.classList.add("mff-lock");
  const shift = Math.round(body.getBoundingClientRect().width - before);
  if (shift > 0) {
    padded = true;
    savedPadding = body.style.paddingRight;
    body.style.paddingRight = `${shift}px`;
    root.style.setProperty("--mff-sbw", `${shift}px`);
  }
  getLenis()?.stop();
}

export function unlockScroll(): void {
  if (locks === 0) return;
  locks -= 1;
  if (locks > 0) return;
  const root = document.documentElement;
  root.classList.remove("mff-lock");
  if (padded) {
    document.body.style.paddingRight = savedPadding;
    root.style.removeProperty("--mff-sbw");
    padded = false;
  }
  getLenis()?.start();
}
