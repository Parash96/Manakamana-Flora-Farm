/**
 * The caller's address. Cloudflare sets cf-connecting-ip itself (a client cannot forge it), whereas it
 * only APPENDS to a client-sent x-forwarded-for, so the first XFF entry is spoofable there. Order:
 * cf-connecting-ip, then the first x-forwarded-for entry (other hosts), else "local".
 */
export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const first = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || "local";
}
