/**
 * Pure maths for the home category ring (CategoryRing). The ring holds `n` cards spaced evenly
 * around a vertical axis; scroll progress through the pinned section (0..1) turns it so each card
 * comes to the front in turn: progress 0 = card 0 in front, progress 1 = the last card in front.
 */

export type RingState = {
  /** Continuous position, 0..n-1 (1.5 = halfway between card 1 and card 2). */
  pos: number;
  /** The card nearest the front. */
  active: number;
};

export type CardPose = {
  /** Angle of the card around the ring relative to the front, in degrees (-180..180]. */
  angle: number;
  /** 1 at the front, 0 at the side, -1 at the back. */
  facing: number;
  /** Card opacity: 1 in front, fading out as it turns away; 0 behind the ring. */
  opacity: number;
  /** Strength of the dark veil laid over a card that is not in front (0..1). */
  shade: number;
  /** Stacking order: the front card is highest. */
  z: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Scroll progress (0..1, clamped) → ring position and the active card. */
export function ringState(progress: number, n: number): RingState {
  if (n <= 1) return { pos: 0, active: 0 };
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const pos = p * (n - 1);
  return { pos, active: clamp(Math.round(pos), 0, n - 1) };
}

/** The progress (0..1) that brings card `index` to the front. */
export function progressForIndex(index: number, n: number): number {
  if (n <= 1) return 0;
  return clamp(index, 0, n - 1) / (n - 1);
}

/** Degrees between neighbouring cards. */
export function stepAngle(n: number): number {
  return n > 0 ? 360 / n : 0;
}

/** Pose of card `index` when the ring is at position `pos`. */
export function cardPose(index: number, pos: number, n: number): CardPose {
  const step = stepAngle(n);
  let angle = (index - pos) * step;
  angle = ((((angle + 180) % 360) + 360) % 360) - 180; // wrap to [-180, 180)
  if (angle === -180) angle = 180;
  const facing = Math.cos((angle * Math.PI) / 180);
  // Fully visible within ±0.5 step, fading to nothing once the card turns past ~110°.
  const opacity = clamp((facing + 0.35) / 0.65, 0, 1);
  const shade = clamp((1 - facing) * 0.75, 0, 0.8);
  const z = Math.round((facing + 1) * 50);
  return { angle, facing, opacity, shade, z };
}

/** Scroll offset (px) that brings card `index` to the front, given the section's scroll range. */
export function scrollForIndex(index: number, n: number, start: number, end: number): number {
  return start + progressForIndex(index, n) * (end - start);
}

/**
 * Card to settle on when scrolling stops at `progress`, or null: already on a card (within 0.02),
 * or within ~3% of either end of the section, where the user is leaving and must not be pulled back.
 */
export function settleTarget(progress: number, n: number, edge = 0.03): number | null {
  if (!Number.isFinite(progress) || progress < edge || progress > 1 - edge) return null;
  const { pos } = ringState(progress, n);
  const nearest = Math.round(pos);
  return Math.abs(pos - nearest) < 0.02 ? null : nearest;
}
