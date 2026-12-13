import { describe, expect, it } from "vitest";
import { cardPose, progressForIndex, ringState, scrollForIndex, settleTarget, stepAngle } from "@/motion/ring";

describe("category ring maths", () => {
  it("maps scroll progress to a ring position and the nearest active card", () => {
    expect(ringState(0, 5)).toEqual({ pos: 0, active: 0 });
    expect(ringState(1, 5)).toEqual({ pos: 4, active: 4 });
    expect(ringState(0.5, 5)).toEqual({ pos: 2, active: 2 });
    expect(ringState(0.3, 5).active).toBe(1); // pos 1.2
    expect(ringState(0.4, 5).active).toBe(2); // pos 1.6
  });

  it("clamps out-of-range and non-finite progress", () => {
    expect(ringState(-0.4, 5)).toEqual({ pos: 0, active: 0 });
    expect(ringState(3, 5)).toEqual({ pos: 4, active: 4 });
    expect(ringState(Number.NaN, 5)).toEqual({ pos: 0, active: 0 });
    expect(ringState(0.7, 1)).toEqual({ pos: 0, active: 0 });
  });

  it("gives the progress and scroll offset that bring each card to the front", () => {
    expect([0, 1, 2, 3, 4].map((i) => progressForIndex(i, 5))).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(progressForIndex(9, 5)).toBe(1);
    expect(scrollForIndex(2, 5, 1000, 3000)).toBe(2000);
    for (let i = 0; i < 5; i++) expect(ringState(progressForIndex(i, 5), 5).active).toBe(i);
  });

  it("spaces cards evenly and puts the active card at the front, facing the viewer", () => {
    expect(stepAngle(5)).toBe(72);
    const front = cardPose(2, 2, 5);
    expect(front.angle).toBe(0);
    expect(front.facing).toBeCloseTo(1);
    expect(front.opacity).toBe(1);
    expect(front.shade).toBeCloseTo(0);
    const right = cardPose(3, 2, 5);
    expect(right.angle).toBe(72);
    expect(cardPose(1, 2, 5).angle).toBe(-72);
    expect(right.z).toBeLessThan(front.z);
    expect(right.shade).toBeGreaterThan(0.3);
  });

  it("wraps angles round the ring and hides cards behind it", () => {
    const back = cardPose(4, 0, 5); // 288° → -72°
    expect(back.angle).toBe(-72);
    const far = cardPose(2, 0, 5); // 144°
    expect(far.angle).toBe(144);
    expect(far.opacity).toBe(0);
    expect(cardPose(0, 2.5, 5).angle).toBe(180);
  });

  it("settles between two cards on the nearer one, but never near the section's ends", () => {
    expect(settleTarget(0.3, 5)).toBe(1); // pos 1.2 → card 1
    expect(settleTarget(0.4, 5)).toBe(2); // pos 1.6 → card 2
    expect(settleTarget(0.5, 5)).toBeNull(); // already on card 2
    expect(settleTarget(0.02, 5)).toBeNull(); // leaving upwards: no pull back
    expect(settleTarget(0.98, 5)).toBeNull(); // leaving downwards: no pull back
  });
});
