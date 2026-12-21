/**
 * Pure parts of the site-wide petal / leaf / pollen background (Ambient.tsx): how many particles a
 * screen gets, how each one is spawned, and how the pointer pushes them away. Kept free of the DOM
 * so they can be tested.
 */

/**
 * "quiet": pages built round forms (checkout, contact, cart), sparsest and faintest.
 * "page": other content pages (sparse, text first). "home": the home page. "rich": the category ring.
 */
export type AmbientLevel = "quiet" | "page" | "home" | "rich";

export type Device = {
  width: number;
  height: number;
  /** navigator.hardwareConcurrency (0 or undefined = unknown). */
  cores?: number;
  /** navigator.deviceMemory in GB (undefined = unknown). */
  memory?: number;
  /** true on touch-first devices (pointer: coarse). */
  coarse?: boolean;
};

/** Particles per million CSS pixels, and the floor/ceiling per level. */
const DENSITY: Record<AmbientLevel, { perMpx: number; min: number; max: number }> = {
  quiet: { perMpx: 10, min: 4, max: 14 },
  page: { perMpx: 19, min: 8, max: 30 },
  home: { perMpx: 28, min: 12, max: 42 },
  rich: { perMpx: 44, min: 16, max: 64 },
};

/** Device-pixel-ratio cap for the canvas: sharp enough, never a 3x fill-rate bill. */
export const MAX_DPR = 1.5;

export function canvasDpr(dpr: number | undefined): number {
  const d = Number.isFinite(dpr) && (dpr as number) > 0 ? (dpr as number) : 1;
  return Math.min(d, MAX_DPR);
}

/** True for phones/tablets and machines with few cores or little memory. */
export function lowPower(d: Device): boolean {
  return (d.cores !== undefined && d.cores > 0 && d.cores <= 4) || (d.memory !== undefined && d.memory <= 4);
}

/** How many particles to keep alive for this viewport, level and device. */
export function particleCount(level: AmbientLevel, d: Device): number {
  const { perMpx, min, max } = DENSITY[level];
  const mpx = Math.max(0, d.width) * Math.max(0, d.height) / 1e6;
  let n = mpx * perMpx;
  if (lowPower(d)) n *= 0.55;
  if (d.coarse) n *= 0.75;
  const floor = lowPower(d) || d.coarse ? Math.ceil(min * 0.6) : min;
  return Math.round(Math.min(max, Math.max(floor, n)));
}

export type Kind = "petal" | "leaf" | "pollen";

export type Particle = {
  kind: Kind;
  /** Index into the colour palette of its kind. */
  tone: number;
  x: number;
  y: number;
  /** Size in CSS px (petal/leaf length, pollen diameter). */
  size: number;
  /** 0.35 (far) .. 1 (near): scales speed, size, alpha and scroll parallax. */
  depth: number;
  /** Fall speed, px/s. */
  vy: number;
  /** Side drift, px/s. */
  vx: number;
  sway: number;
  swayFreq: number;
  phase: number;
  rot: number;
  spin: number;
  /** Flutter (3D flip) frequency, Hz. */
  flip: number;
  alpha: number;
  /** 0.35..1: eased factor that fades the particle while it drifts behind a block of text. */
  dim: number;
  /** Pointer push, decays each frame. */
  px: number;
  py: number;
};

export const TONES: Record<Kind, number> = { petal: 4, leaf: 3, pollen: 2 };

/** Near-cream tones (blush petal, cream pollen): kept off text-led pages so they never read as specks in the copy. */
export const LIGHT_TONES: Record<Kind, number[]> = { petal: [2], leaf: [], pollen: [1] };

/** Most opaque a particle may be on text-led pages. */
export const ALPHA_CAP: Partial<Record<AmbientLevel, number>> = { page: 0.55, quiet: 0.42 };

/** Re-fit a particle to a level: swap a near-cream tone for a darker one and cap its alpha. */
export function fitToLevel(p: Particle, level: AmbientLevel, rand: () => number): Particle {
  const cap = ALPHA_CAP[level];
  if (cap === undefined) return p;
  const light = LIGHT_TONES[p.kind];
  if (light.includes(p.tone)) {
    const ok = Array.from({ length: TONES[p.kind] }, (_, i) => i).filter((i) => !light.includes(i));
    p.tone = ok[Math.floor(rand() * ok.length)] ?? 0;
  }
  p.alpha = Math.min(p.alpha, cap);
  return p;
}

/**
 * A new particle. `initial` scatters it anywhere on screen (first fill); otherwise it starts just
 * above the top edge so the screen refills from the sky.
 */
export function spawnParticle(rand: () => number, w: number, h: number, initial: boolean, level: AmbientLevel = "home"): Particle {
  const r = rand();
  const kind: Kind = r < 0.4 ? "petal" : r < 0.8 ? "leaf" : "pollen";
  const depth = 0.35 + rand() * 0.65;
  const base = kind === "pollen" ? 2.5 + rand() * 3 : kind === "leaf" ? 32 + rand() * 16 : 25 + rand() * 14;
  const size = base * (0.6 + depth * 0.5);
  const fall = kind === "pollen" ? 6 + rand() * 10 : 14 + rand() * 22;
  const p: Particle = {
    kind,
    tone: Math.floor(rand() * TONES[kind]),
    x: rand() * w,
    y: initial ? rand() * h : -size * 2 - rand() * h * 0.25,
    size,
    depth,
    vy: fall * (0.5 + depth * 0.6),
    vx: (rand() - 0.5) * 10,
    sway: kind === "pollen" ? 6 + rand() * 8 : 12 + rand() * 22,
    swayFreq: 0.15 + rand() * 0.35,
    phase: rand() * Math.PI * 2,
    rot: rand() * Math.PI * 2,
    spin: (rand() - 0.5) * 1.2,
    flip: 0.2 + rand() * 0.5,
    alpha: (kind === "pollen" ? 0.35 + rand() * 0.35 : 0.55 + rand() * 0.4) * (0.65 + depth * 0.35),
    dim: 1,
    px: 0,
    py: 0,
  };
  return fitToLevel(p, level, rand);
}

/**
 * Push (px/s) on a particle at (x, y) from a pointer at (mx, my): away from the pointer, strongest
 * at the centre, nothing beyond `radius`.
 */
export function repel(x: number, y: number, mx: number, my: number, radius = 130, strength = 260): { dx: number; dy: number } {
  const dx = x - mx;
  const dy = y - my;
  const dist = Math.hypot(dx, dy);
  if (dist >= radius || dist === 0) return { dx: 0, dy: 0 };
  const f = (1 - dist / radius) ** 2 * strength;
  return { dx: (dx / dist) * f, dy: (dy / dist) * f };
}

/** Lowest factor a particle is dimmed to while it drifts behind text. */
export const TEXT_DIM = 0.35;
/** Distance (CSS px) outside a text block over which the dimming eases back to nothing. */
export const TEXT_DIM_FEATHER = 28;

/** A text block in document coordinates: [left, top, right, bottom]. */
export type Box = readonly [number, number, number, number];

/**
 * Target alpha factor for a particle at viewport (x, y) given text blocks in document coordinates
 * and the current scroll offset: TEXT_DIM inside a block, easing to 1 across TEXT_DIM_FEATHER outside it.
 */
export function textDim(x: number, y: number, boxes: readonly Box[], scrollY: number): number {
  const dy = y + scrollY;
  let f = 1;
  for (const [l, t, r, b] of boxes) {
    if (dy < t - TEXT_DIM_FEATHER || dy > b + TEXT_DIM_FEATHER) continue;
    const ox = Math.max(l - x, 0, x - r);
    const oy = Math.max(t - dy, 0, dy - b);
    const d = Math.hypot(ox, oy);
    if (d >= TEXT_DIM_FEATHER) continue;
    const k = d / TEXT_DIM_FEATHER;
    f = Math.min(f, TEXT_DIM + (1 - TEXT_DIM) * k * k * (3 - 2 * k));
  }
  return f;
}

/** Small deterministic PRNG (mulberry32) so tests and first frames are reproducible. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
