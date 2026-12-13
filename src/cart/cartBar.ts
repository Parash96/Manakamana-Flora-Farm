import { stripLang } from "@/i18n/paths";

/** sessionStorage: the shopper closed the cart drawer this session (later adds go to the bar). */
export const DISMISSED_KEY = "mff-cart-dismissed";
/** sessionStorage: the cart bar is minimised to a pill. */
export const BAR_MIN_KEY = "mff-cart-bar-min";

/** Whether an add should open the drawer: only until the shopper has closed it once. */
export function addOpensDrawer(dismissed: boolean, openDrawer?: boolean): boolean {
  return openDrawer !== false && !dismissed;
}

/** /cart and /checkout (any language) already show the cart in full. */
export function isCartPage(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return /^\/(cart|checkout)(\/|$)/.test(stripLang(pathname));
}

/** The floating cart bar shows when there is something in the cart and nowhere else shows it. */
export function cartBarVisible(s: { ready: boolean; count: number; drawerOpen: boolean; pathname: string | null | undefined }): boolean {
  return s.ready && s.count > 0 && !s.drawerOpen && !isCartPage(s.pathname);
}

export function readFlag(key: string): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function writeFlag(key: string, on: boolean): void {
  try {
    if (on) window.sessionStorage.setItem(key, "1");
    else window.sessionStorage.removeItem(key);
  } catch {
    /* private mode: the flag just won't survive a reload */
  }
}
