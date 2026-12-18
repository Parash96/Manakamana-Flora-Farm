/** Browser side of the Khalti hand-off. The payment URL arrives from our server; only Khalti's own pages are followed. */

export function isKhaltiPaymentUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "khalti.com" || u.hostname.endsWith(".khalti.com"));
  } catch {
    return false;
  }
}

/** Top-level navigation to Khalti's payment page. false for anything that is not an https khalti.com URL. */
export function goToKhalti(url: unknown): boolean {
  if (!isKhaltiPaymentUrl(url)) return false;
  window.location.assign(url);
  return true;
}
