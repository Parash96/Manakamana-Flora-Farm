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

/** What the motion layer may do, decided from the user's settings and the input device. */
export type MotionEnv = { reduced: boolean; fine: boolean };

export function motionEnv(): MotionEnv {
  return { reduced: reducedMotion(), fine: finePointer() };
}

/** The flower cursor: mouse/trackpad only, never on touch, never under reduced motion. */
export function flowerCursorAllowed(env: MotionEnv = motionEnv()): boolean {
  return env.fine && !env.reduced;
}

/** The drifting petal background: off under reduced motion (nothing is drawn). */
export function ambientAllowed(env: MotionEnv = motionEnv()): boolean {
  return !env.reduced;
}

/** The scroll-turned category ring; reduced motion (and no JS) keep the static grid. */
export function ringAllowed(env: MotionEnv = motionEnv()): boolean {
  return !env.reduced;
}
