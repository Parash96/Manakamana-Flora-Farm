/** A photo's 1200x630 JPEG share card, stored beside its variants as `<base>-og.jpg` (see saveImage.ts, scripts/og-crops.mjs). */
const VARIANT = /-(480|960|1600|2400)\.(webp|jpg)$/;

/** The share-card URL for a photo variant URL, or null when the URL is not a variant. */
export function ogUrlFor(variantUrl: string): string | null {
  return VARIANT.test(variantUrl) ? variantUrl.replace(VARIANT, "-og.jpg") : null;
}
