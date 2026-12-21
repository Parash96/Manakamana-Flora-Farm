import { describe, expect, it } from "vitest";
import { canvasDpr, fitToLevel, LIGHT_TONES, lowPower, particleCount, repel, seeded, spawnParticle, textDim, TEXT_DIM, TEXT_DIM_FEATHER, TONES } from "@/motion/ambientMath";

const desktop = { width: 1440, height: 900, cores: 10, memory: 8 };
const phone = { width: 390, height: 844, cores: 6, memory: 4, coarse: true };

describe("ambient particle counts", () => {
  it("gives content pages fewer particles than home, and the ring the most", () => {
    const page = particleCount("page", desktop);
    const home = particleCount("home", desktop);
    const rich = particleCount("rich", desktop);
    expect(page).toBeLessThan(home);
    expect(home).toBeLessThan(rich);
    expect(page).toBeGreaterThanOrEqual(8);
    expect(page).toBeLessThanOrEqual(30);
    expect(rich).toBeLessThanOrEqual(64);
  });

  it("scales with the viewport and is capped on huge screens", () => {
    expect(particleCount("home", { ...desktop, width: 2560, height: 1440 })).toBeGreaterThan(particleCount("home", desktop));
    expect(particleCount("rich", { ...desktop, width: 7680, height: 4320 })).toBe(64);
  });

  it("cuts back on phones and low-power devices but keeps a few", () => {
    expect(lowPower(phone)).toBe(true);
    expect(lowPower({ ...desktop, cores: 4 })).toBe(true);
    expect(lowPower(desktop)).toBe(false);
    const p = particleCount("page", phone);
    expect(p).toBeGreaterThanOrEqual(4);
    expect(p).toBeLessThan(particleCount("page", desktop));
    expect(particleCount("rich", phone)).toBeLessThan(particleCount("rich", desktop));
    expect(particleCount("page", { width: 0, height: 0 })).toBe(8);
  });

  it("caps the canvas pixel ratio", () => {
    expect(canvasDpr(3)).toBe(1.5);
    expect(canvasDpr(1)).toBe(1);
    expect(canvasDpr(undefined)).toBe(1);
  });
});

describe("ambient particle spawning", () => {
  it("spawns petals, leaves and pollen inside the screen on the first fill", () => {
    const rand = seeded(7);
    const kinds = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const p = spawnParticle(rand, 1000, 800, true);
      kinds.add(p.kind);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1000);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(800);
      expect(p.vy).toBeGreaterThan(0);
      expect(p.alpha).toBeGreaterThan(0);
      expect(p.alpha).toBeLessThanOrEqual(0.95);
      expect(p.tone).toBeLessThan(TONES[p.kind]);
    }
    expect(kinds).toEqual(new Set(["petal", "leaf", "pollen"]));
  });

  it("respawns above the top edge", () => {
    const rand = seeded(3);
    for (let i = 0; i < 50; i++) expect(spawnParticle(rand, 1000, 800, false).y).toBeLessThan(0);
  });
});

describe("pointer repulsion", () => {
  it("pushes particles away from the pointer, harder when closer, not at all when far", () => {
    const near = repel(110, 100, 100, 100);
    const nearer = repel(105, 100, 100, 100);
    expect(near.dx).toBeGreaterThan(0);
    expect(near.dy).toBeCloseTo(0);
    expect(nearer.dx).toBeGreaterThan(near.dx);
    expect(repel(100, 60, 100, 100).dy).toBeLessThan(0);
    expect(repel(400, 400, 100, 100)).toEqual({ dx: 0, dy: 0 });
    expect(repel(100, 100, 100, 100)).toEqual({ dx: 0, dy: 0 });
  });
});

describe("readability on content pages", () => {
  it("uses no near-cream tones and caps alpha on content and form pages", () => {
    for (const level of ["page", "quiet"] as const) {
      const rand = seeded(11);
      for (let i = 0; i < 400; i++) {
        const p = spawnParticle(rand, 1000, 800, true, level);
        expect(LIGHT_TONES[p.kind]).not.toContain(p.tone);
        expect(p.alpha).toBeLessThanOrEqual(level === "quiet" ? 0.42 : 0.55);
      }
    }
  });

  it("keeps the full palette on home", () => {
    const rand = seeded(5);
    const tones = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const p = spawnParticle(rand, 1000, 800, true, "home");
      tones.add(`${p.kind}${p.tone}`);
    }
    expect(tones.has(`petal${LIGHT_TONES.petal[0]}`)).toBe(true);
  });

  it("re-fits a particle that drifts onto a content page", () => {
    const rand = seeded(2);
    const p = { ...spawnParticle(rand, 100, 100, true, "home"), kind: "petal" as const, tone: LIGHT_TONES.petal[0], alpha: 0.65 };
    fitToLevel(p, "page", rand);
    expect(LIGHT_TONES.petal).not.toContain(p.tone);
    expect(p.alpha).toBeLessThanOrEqual(0.55);
  });

  it("is sparsest on form pages (checkout, contact)", () => {
    expect(particleCount("quiet", desktop)).toBeLessThan(particleCount("page", desktop));
  });
});

describe("ambient text dimming", () => {
  const boxes = [[100, 200, 500, 260]] as const;
  it("dims inside a text block, eases out over the feather, and is clear beyond it", () => {
    expect(textDim(300, 230, boxes, 0)).toBeCloseTo(TEXT_DIM);
    const mid = textDim(300, 260 + TEXT_DIM_FEATHER / 2, boxes, 0);
    expect(mid).toBeGreaterThan(TEXT_DIM);
    expect(mid).toBeLessThan(1);
    expect(textDim(300, 260 + TEXT_DIM_FEATHER, boxes, 0)).toBe(1);
    expect(textDim(900, 230, boxes, 0)).toBe(1);
  });
  it("uses document coordinates: scrolling moves the particle relative to the box", () => {
    expect(textDim(300, 30, boxes, 200)).toBeCloseTo(TEXT_DIM);
    expect(textDim(300, 30, boxes, 0)).toBe(1);
    expect(textDim(300, 30, [], 0)).toBe(1);
  });
});
