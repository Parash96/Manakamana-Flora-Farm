/**
 * Wheel/touch input → category-ring steps. Pure (no DOM), so the rules are unit-tested.
 *
 * One gesture = one card: a mouse-wheel notch, or a touchpad swipe together with its inertia
 * tail. A gesture starts when the wheel stream has been quiet for QUIET_MS, when it reverses
 * after the turn, or when (after the turn) the deltas clearly rise again after decaying — a new
 * swipe starting while the previous tail is still running. Everything else in a gesture is
 * swallowed, so one stroke never skips two cards.
 *
 * At the ends the page is released: a downward gesture on the last card (or upward on the first)
 * is not captured, and the page scrolls on. When the pointer is outside the section, nothing is
 * captured. If the section is not yet in place (scrolled part-way), a gesture travelling towards
 * it "docks" it (the component scrolls it into place) instead of turning; one travelling away is
 * left to the page, so leaving never pulls the user back.
 */

/** How long the wheel must be quiet before the next delta starts a new gesture. */
export const QUIET_MS = 200;
/** The turn (and its input lock) — the component animates for about this long. */
export const TURN_MS = 820;
/** Section-top offsets (px) within this count as "in place". */
export const ALIGN_PX = 4;

export type WheelSample = {
  /** Event time in ms. */
  t: number;
  dx: number;
  dy: number;
  /** deltaMode was lines/pages (a classic mouse wheel). */
  line?: boolean;
};

export type RingContext = {
  /** Card in front now (or being turned to). */
  index: number;
  n: number;
  /** Pointer is inside the ring section (and the section is mostly on screen). */
  engaged: boolean;
  /** Section top relative to the viewport top, in px (0 = in place). */
  offset: number;
};

export type WheelAction = "none" | "step" | "dock";
export type WheelDecision = { capture: boolean; action: WheelAction; dir: 1 | -1 };

type Gesture = {
  kind: "step" | "dock" | "pass";
  /** Why a pass gesture passes: "away" may still dock mid-stroke; "end" never captures. */
  why?: "away" | "end";
  dir: 1 | -1;
  lastT: number;
  lockUntil: number;
  /** Smallest delta since the turn ended (decay floor), for spotting a new swipe. */
  trough: number;
  last: number;
};

export function createWheelStepper(opts: { quietMs?: number; turnMs?: number } = {}) {
  const quietMs = opts.quietMs ?? QUIET_MS;
  const turnMs = opts.turnMs ?? TURN_MS;
  let g: Gesture | null = null;

  const decide = (dir: 1 | -1, ctx: RingContext): Pick<Gesture, "kind" | "why"> => {
    if (!ctx.engaged) return { kind: "pass", why: "away" };
    if (Math.abs(ctx.offset) > ALIGN_PX) {
      // Travelling towards the section (it's below and we go down, or above and we go up): dock.
      return dir * ctx.offset > 0 ? { kind: "dock" } : { kind: "pass", why: "away" };
    }
    if ((dir > 0 && ctx.index >= ctx.n - 1) || (dir < 0 && ctx.index <= 0)) return { kind: "pass", why: "end" };
    return { kind: "step" };
  };

  const start = (s: WheelSample, dir: 1 | -1, mag: number, ctx: RingContext): WheelDecision => {
    const d = decide(dir, ctx);
    g = { ...d, dir, lastT: s.t, lockUntil: d.kind === "pass" ? s.t : s.t + turnMs, trough: mag, last: mag };
    return { capture: d.kind !== "pass", action: d.kind === "pass" ? "none" : d.kind, dir };
  };

  return {
    feed(s: WheelSample, ctx: RingContext): WheelDecision {
      const horizontal = Math.abs(s.dx) > Math.abs(s.dy);
      const delta = horizontal ? s.dx : s.dy;
      const mag = Math.abs(delta);
      const dir: 1 | -1 = delta < 0 ? -1 : 1;
      if (mag < 0.5) return { capture: !!g && g.kind !== "pass" && s.t - g.lastT <= quietMs, action: "none", dir: g?.dir ?? 1 };

      if (!g || s.t - g.lastT > quietMs) return start(s, dir, mag, ctx);

      const unlocked = s.t >= g.lockUntil;
      const reversed = dir !== g.dir;
      // A new swipe while the old tail decays: deltas climb well above the lowest point so far.
      const rising = mag >= 12 && mag >= g.trough * 2.5;
      // A classic wheel turned again after the turn: equal, large notches (tails decay instead).
      const notch = s.line === true || (mag >= 50 && Math.abs(mag - g.last) < 0.01);
      if (unlocked && (reversed || rising || notch)) return start(s, dir, mag, ctx);

      g.lastT = s.t;
      g.last = mag;
      // The trough only counts after the turn: the stroke's own ramp-up must not look like a rise.
      g.trough = unlocked ? Math.min(g.trough, mag) : mag;

      // A stroke that was scrolling the page towards the section docks it when it gets there.
      if (g.kind === "pass" && g.why === "away") {
        const d = decide(g.dir, ctx);
        if (d.kind === "dock") {
          g.kind = "dock";
          g.why = undefined;
          g.lockUntil = s.t + turnMs;
          return { capture: true, action: "dock", dir: g.dir };
        }
      }
      return { capture: g.kind !== "pass", action: "none", dir: g.dir };
    },
    reset() {
      g = null;
    },
  };
}

/** Touch: a horizontal swipe of at least 40px turns one card (finger left = next). Else 0. */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return 0;
  return dx < 0 ? 1 : -1;
}
