import type Lenis from "lenis";

/** The page's Lenis instance (null under reduced motion or before it loads). */
let instance: Lenis | null = null;

export function getLenis(): Lenis | null {
  return instance;
}

export function setLenis(l: Lenis | null): void {
  instance = l;
}
