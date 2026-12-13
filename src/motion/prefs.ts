/** Client-side motion capability checks. Missing matchMedia (tests, old browsers) = no motion. */
function mq(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

export function reducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return mq("(prefers-reduced-motion: reduce)");
}

export function finePointer(): boolean {
  return mq("(pointer: fine)");
}
