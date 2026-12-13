/**
 * Opening WhatsApp, kept behind one module so tests can replace it.
 *
 * Desktop: a blank tab is reserved synchronously inside the click handler (popup blockers allow
 * that), then pointed at wa.me once the server has answered, or closed if there is nothing to open.
 * Mobile: no popup; the app navigates the current tab (see `isMobileDevice`).
 */
export interface ReservedWindow {
  go(url: string): void;
  close(): void;
}

export function isMobileDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 767px)").matches;
}

export function reserveWindow(): ReservedWindow {
  const w = window.open("about:blank", "_blank");
  if (w) {
    try {
      w.opener = null;
    } catch {
      /* cross-origin guard; ignore */
    }
  }
  return {
    go(url) {
      if (w && !w.closed) w.location.href = url;
      else window.open(url, "_blank", "noopener,noreferrer");
    },
    close() {
      if (w && !w.closed) w.close();
    },
  };
}

/** Navigates the current tab (mobile: hands off to the WhatsApp app). */
export function openUrl(url: string): void {
  window.location.href = url;
}
