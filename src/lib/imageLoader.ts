/**
 * next/image loader. Product photos are pre-built as WebP at 480/960/1600 px
 * (".../<name>-960.webp"; category photos also 2400), so we pick the smallest variant at least as wide as requested
 * instead of re-encoding through /_next/image. Other images are served as they are.
 */
const VARIANT = /-(480|960|1600|2400)\.webp$/;
const SIZES = [480, 960, 1600];
/** Home-carousel category photos also have a 2400 px variant. */
const CATEGORY_SIZES = [480, 960, 1600, 2400];

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  if (!VARIANT.test(src)) return src;
  const sizes = src.startsWith("/img/categories/") ? CATEGORY_SIZES : SIZES;
  const size = sizes.find((s) => s >= width) ?? sizes[sizes.length - 1];
  return src.replace(VARIANT, `-${size}.webp`);
}
