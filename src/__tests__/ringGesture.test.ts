import { describe, expect, it } from "vitest";
import { createWheelStepper, swipeStep, type RingContext, type WheelDecision } from "@/motion/ringGesture";

/** A ring section in place (aligned), pointer inside, on card `index` of 5. */
const at = (index: number, extra: Partial<RingContext> = {}): RingContext => ({ index, n: 5, engaged: true, offset: 0, ...extra });

type Sample = { t: number; dx?: number; dy: number; line?: boolean };

/** Feeds samples, moving `index` by each step the way the component does. */
function run(samples: Sample[], start = 0, ctx: (index: number) => RingContext = (i) => at(i)) {
  const s = createWheelStepper();
  let index = start;
  const out: WheelDecision[] = [];
  for (const x of samples) {
    const d = s.feed({ t: x.t, dx: x.dx ?? 0, dy: x.dy, line: x.line }, ctx(index));
    if (d.action === "step") index += d.dir;
    out.push(d);
  }
  return { index, out, steps: out.filter((d) => d.action === "step").length };
}

/** A touchpad stroke: deltas ramp up, then the inertia tail decays (events every 16 ms). */
function touchpadStroke(t0: number, dir = 1, peak = 70, ms = 1600): Sample[] {
  const out: Sample[] = [];
  for (let t = 0; t <= ms; t += 16) {
    const ramp = Math.min(1, t / 80);
    const decay = t < 120 ? 1 : Math.exp(-(t - 120) / 320);
    const v = Math.max(1, Math.round(peak * ramp * decay));
    out.push({ t: t0 + t, dy: dir * v });
  }
  return out;
}

describe("wheel → ring steps", () => {
  it("one mouse-wheel notch turns one card", () => {
    const r = run([{ t: 0, dy: 100 }]);
    expect(r.out[0]).toEqual({ capture: true, action: "step", dir: 1 });
    expect(r.index).toBe(1);
  });

  it("separate notches each turn one card", () => {
    const r = run([{ t: 0, dy: 100 }, { t: 1000, dy: 100 }, { t: 2000, dy: -100 }]);
    expect(r.steps).toBe(3);
    expect(r.index).toBe(1);
  });

  it("notches during the turn are swallowed, not queued", () => {
    const r = run([{ t: 0, dy: 100 }, { t: 60, dy: 100 }, { t: 140, dy: 100 }]);
    expect(r.steps).toBe(1);
    expect(r.out.every((d) => d.capture)).toBe(true);
  });

  it("a whole touchpad stroke with its inertia tail turns exactly one card", () => {
    const r = run(touchpadStroke(0));
    expect(r.steps).toBe(1);
    expect(r.out.every((d) => d.capture)).toBe(true);
  });

  it("a long, slow inertia tail (beyond the turn) still counts as the same stroke", () => {
    const r = run(touchpadStroke(0, 1, 120, 3000));
    expect(r.steps).toBe(1);
  });

  it("a new stroke after a pause turns the next card", () => {
    const r = run([...touchpadStroke(0, 1, 70, 900), ...touchpadStroke(1200)]);
    expect(r.steps).toBe(2);
    expect(r.index).toBe(2);
  });

  it("a fresh swipe that starts while the last tail is still decaying is a new stroke", () => {
    const first = touchpadStroke(0, 1, 80, 1000); // tail is down to ~5 by the end
    const second = touchpadStroke(1016, 1, 80, 600);
    const r = run([...first, ...second]);
    expect(r.steps).toBe(2);
  });

  it("horizontal touchpad swipes step too (right = next)", () => {
    const r = run([{ t: 0, dx: 40, dy: 3 }]);
    expect(r.out[0]).toMatchObject({ action: "step", dir: 1 });
    const l = run([{ t: 0, dx: -40, dy: 0 }], 2);
    expect(l.index).toBe(1);
  });

  it("reversing direction after the turn is a new stroke", () => {
    const r = run([{ t: 0, dy: 30 }, { t: 100, dy: 10 }, { t: 900, dy: -30 }], 1);
    expect(r.steps).toBe(2);
    expect(r.index).toBe(1);
  });
});

describe("ends release the page", () => {
  it("scrolling down on the last card is not captured (the page moves on to Featured)", () => {
    const r = run([{ t: 0, dy: 100 }], 4);
    expect(r.out[0]).toEqual({ capture: false, action: "none", dir: 1 });
  });

  it("scrolling up on the first card is not captured", () => {
    const r = run([{ t: 0, dy: -100 }], 0);
    expect(r.out[0].capture).toBe(false);
  });

  it("the stroke that reaches the last card keeps its tail; the next stroke passes through", () => {
    const r = run([...touchpadStroke(0, 1, 70, 900), ...touchpadStroke(1300)], 3);
    expect(r.index).toBe(4);
    expect(r.out.slice(0, 57).every((d) => d.capture)).toBe(true);
    expect(r.out.slice(57).every((d) => !d.capture)).toBe(true);
  });

  it("a released stroke stays released even if it turns back inside the section", () => {
    const r = run([{ t: 0, dy: 100 }, { t: 40, dy: 100 }], 4);
    expect(r.out.map((d) => d.capture)).toEqual([false, false]);
  });
});

describe("pointer outside / section not in place", () => {
  it("never captures when the pointer is outside the section", () => {
    const r = run([{ t: 0, dy: 100 }, { t: 1000, dy: -100 }], 2, (i) => at(i, { engaged: false }));
    expect(r.out.every((d) => !d.capture && d.action === "none")).toBe(true);
  });

  it("docks the section first when scrolling towards it, without turning", () => {
    // Section top is 200px below the viewport top and we scroll down: dock.
    const r = run([{ t: 0, dy: 100 }], 0, (i) => at(i, { offset: 200 }));
    expect(r.out[0]).toEqual({ capture: true, action: "dock", dir: 1 });
    expect(r.index).toBe(0);
  });

  it("does not pull back when scrolling away from a half-visible section", () => {
    // Section top is above the viewport (we're leaving downwards): let the page go.
    const r = run([{ t: 0, dy: 100 }], 4, (i) => at(i, { offset: -300 }));
    expect(r.out[0].capture).toBe(false);
    const up = run([{ t: 0, dy: -100 }], 0, (i) => at(i, { offset: 300 }));
    expect(up.out[0].capture).toBe(false);
  });

  it("a page-scrolling stroke that reaches the section docks it mid-stroke", () => {
    const s = createWheelStepper();
    expect(s.feed({ t: 0, dx: 0, dy: 60 }, at(0, { engaged: false, offset: 600 })).capture).toBe(false);
    expect(s.feed({ t: 16, dx: 0, dy: 50 }, at(0, { engaged: true, offset: 250 }))).toEqual({ capture: true, action: "dock", dir: 1 });
    // ...and the rest of that stroke is swallowed.
    expect(s.feed({ t: 32, dx: 0, dy: 40 }, at(0))).toEqual({ capture: true, action: "none", dir: 1 });
  });
});

describe("touch swipes", () => {
  it("a horizontal swipe is one card; vertical swipes and taps are left to the page", () => {
    expect(swipeStep(-80, 10)).toBe(1); // finger moves left → next card
    expect(swipeStep(90, -12)).toBe(-1);
    expect(swipeStep(20, 4)).toBe(0); // too short
    expect(swipeStep(60, 80)).toBe(0); // mostly vertical
  });
});
