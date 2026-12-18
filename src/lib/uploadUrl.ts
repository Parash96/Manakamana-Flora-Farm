/**
 * Is `url` one of OUR uploaded images (see saveImage)? Local mode: same-origin `/uploads/<file>`.
 * Supabase mode: the public URL of the `products` bucket. Anything else (external hosts, data: URLs,
 * path tricks) is refused, so a settings field can never point customers at an arbitrary image.
 */
const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.(webp|jpg|jpeg|png)$/;

export function isOwnUploadUrl(url: string): boolean {
  if (url.startsWith("/uploads/")) return FILE.test(url.slice("/uploads/".length));
  const base = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  if (!base) return false;
  const prefix = `${base}/storage/v1/object/public/products/`;
  return url.startsWith(prefix) && FILE.test(url.slice(prefix.length));
}
