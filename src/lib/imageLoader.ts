/**
 * next/image loader. Product photos are pre-built as WebP at 480/960/1600 px
 * (".../<name>-960.webp"), so we pick the smallest variant at least as wide as requested
 * instead of re-encoding through /_next/image. Other images are served as they are.
 */
const VARIANT = /-(480|960|1600)\.webp$/;
const SIZES = [480, 960, 1600];

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  if (!VARIANT.test(src)) return src;
  const size = SIZES.find((s) => s >= width) ?? 1600;
  return src.replace(VARIANT, `-${size}.webp`);
}
