/**
 * Pure geometry builders for the hero's procedural moth orchid (Phalaenopsis). No model, texture
 * or image files: everything is generated from a seeded PRNG so the live scene and the rendered
 * still match. Scene.tsx turns the results into four meshes (leaves, spikes, instanced petals,
 * small details).
 */
import * as THREE from "three";

/** Soil surface height inside the pot. */
export const SOIL_Y = 0.88;

/** Small deterministic PRNG so the live scene and the rendered still match. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PETAL_PINK = ["#e46aa3", "#ea78ae", "#df5f9c", "#ee86b8"];
const LIP = "#a3195b";
const CENTRE = "#fff1c9";
const BUD = "#e8739f";
const SPIKE = "#7d8f4b";
const STAKE = "#d8cfb4";

type Spike = { yaw: number; len: number; theta0: number; theta1: number; ox: number; oz: number; blooms: number; buds: number };
type Leaf = { yaw: number; len: number; width: number; e0: number; e1: number };

const SPIKES: Spike[] = [
  { yaw: 1.15, len: 2.9, theta0: 0.06, theta1: 1.95, ox: 0.04, oz: -0.02, blooms: 9, buds: 3 },
  { yaw: 4.45, len: 2.5, theta0: 0.1, theta1: 1.85, ox: -0.05, oz: 0.04, blooms: 7, buds: 2 },
];
const LEAVES: Leaf[] = [
  { yaw: 0.3, len: 1.55, width: 0.34, e0: 0.5, e1: -0.55 },
  { yaw: 1.95, len: 1.35, width: 0.3, e0: 0.7, e1: -0.35 },
  { yaw: 3.4, len: 1.6, width: 0.35, e0: 0.5, e1: -0.6 },
  { yaw: 5.0, len: 1.3, width: 0.3, e0: 0.7, e1: -0.3 },
];

/** Accumulates triangles with per-vertex colour so many small parts become one draw call. */
class Merger {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color) {
    const p = g.attributes.position;
    const base = this.pos.length / 3;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.col.push(color.r, color.g, color.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

/** Centre-line of a spike: starts upright and bends outward, arching like a real flower spike. */
function spikeCurve(s: Spike, steps: number) {
  const out = new THREE.Vector3(Math.cos(s.yaw), 0, Math.sin(s.yaw));
  const p = new THREE.Vector3(s.ox, SOIL_Y, s.oz);
  const pts = [p.clone()];
  const ds = s.len / steps;
  for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) / steps;
    const theta = s.theta0 + (s.theta1 - s.theta0) * Math.pow(u, 1.5);
    p.addScaledVector(out, Math.sin(theta) * ds);
    p.y += Math.cos(theta) * ds;
    pts.push(p.clone());
  }
  return { pts, out };
}

/** A thin tapering tube along the points (5 sides) appended into the merger. */
function addTube(m: Merger, pts: THREE.Vector3[], r0: number, r1: number, color: THREE.Color, side: THREE.Vector3) {
  const sides = 5;
  const g = new THREE.BufferGeometry();
  const pos: number[] = [];
  const idx: number[] = [];
  const t = new THREE.Vector3();
  const b = new THREE.Vector3();
  const n = pts.length - 1;
  pts.forEach((c, i) => {
    t.subVectors(pts[Math.min(i + 1, n)], pts[Math.max(i - 1, 0)]).normalize();
    b.crossVectors(t, side).normalize();
    const rad = THREE.MathUtils.lerp(r0, r1, i / n);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      pos.push(
        c.x + (side.x * Math.cos(a) + b.x * Math.sin(a)) * rad,
        c.y + (side.y * Math.cos(a) + b.y * Math.sin(a)) * rad,
        c.z + (side.z * Math.cos(a) + b.z * Math.sin(a)) * rad,
      );
    }
  });
  for (let i = 0; i < n; i++)
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      const v0 = i * sides + k;
      const v1 = i * sides + k2;
      const v2 = (i + 1) * sides + k;
      const v3 = (i + 1) * sides + k2;
      idx.push(v0, v2, v1, v1, v2, v3);
    }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  m.add(g, new THREE.Matrix4(), color);
}

/** Four broad, glossy oval leaves fanning out from the base, folded along the midrib. */
function buildLeaves(): THREE.BufferGeometry {
  const rows = 12;
  const cols = 8;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const dark = new THREE.Color("#143f27");
  const light = new THREE.Color("#2a6e3c");
  const tmp = new THREE.Color();
  LEAVES.forEach((lf, li) => {
    const out = new THREE.Vector3(Math.cos(lf.yaw), 0, Math.sin(lf.yaw));
    const side = new THREE.Vector3(-Math.sin(lf.yaw), 0, Math.cos(lf.yaw));
    const c = new THREE.Vector3(out.x * 0.06, SOIL_Y + 0.04, out.z * 0.06);
    const base = pos.length / 3;
    const ds = lf.len / rows;
    const tan = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    for (let i = 0; i <= rows; i++) {
      const s = i / rows;
      const e = lf.e0 + (lf.e1 - lf.e0) * Math.pow(s, 1.3);
      tan.copy(out).multiplyScalar(Math.cos(e)).setY(Math.sin(e));
      nrm.crossVectors(side, tan).normalize();
      if (i > 0) c.addScaledVector(tan, ds);
      const w = lf.width * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(s * 0.97 + 0.02, 1), 0.78)), 0.7);
      for (let j = 0; j <= cols; j++) {
        const t = (j / cols) * 2 - 1;
        const fold = Math.abs(t) * w * 0.35;
        pos.push(
          c.x + side.x * t * w + nrm.x * fold,
          c.y + side.y * t * w + nrm.y * fold,
          c.z + side.z * t * w + nrm.z * fold,
        );
        tmp.copy(dark).lerp(light, Math.min(1, s * 0.7 + (1 - Math.abs(t)) * 0.25 + (li % 2) * 0.05));
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const a = base + i * (cols + 1) + j;
        const b = a + 1;
        const c2 = a + cols + 1;
        const d = c2 + 1;
        idx.push(a, b, c2, b, d, c2);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Unit petal: 1 long along +Y from its base, widest (±0.5) about 55% of the way up, cupped
 * slightly toward +Z. Shared by every sepal, petal and lip (scaled per instance).
 */
export function petalGeometry(rows = 7, cols = 6): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const s = i / rows;
    const w = 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(s * 0.98 + 0.01, 1), 0.72)), 0.8);
    for (let j = 0; j <= cols; j++) {
      const t = (j / cols) * 2 - 1;
      pos.push(t * w, s, 0.16 * (t * t) * w + 0.06 * s * s);
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export type PetalInstance = { m: THREE.Matrix4; color: THREE.Color };

export type OrchidModel = {
  leaves: THREE.BufferGeometry;
  /** Spikes and stakes. */
  spikes: THREE.BufferGeometry;
  petalGeo: THREE.BufferGeometry;
  /** Every sepal and petal of every bloom. */
  petals: PetalInstance[];
  /** Lips, pale centres and buds. */
  details: THREE.BufferGeometry;
  stats: {
    /** Bloom scale along each spike, base to tip. */
    bloomScales: number[][];
    buds: number[];
  };
};

export function buildOrchid(): OrchidModel {
  const r = rng(31);
  const steps = 24;
  const spikes = new Merger();
  const details = new Merger();
  const petals: PetalInstance[] = [];
  const petalGeo = petalGeometry();
  const budGeo = new THREE.SphereGeometry(1, 8, 6);
  const centreGeo = new THREE.SphereGeometry(1, 8, 6);
  const up = new THREE.Vector3(0, 1, 0);
  const bloomScales: number[][] = [];
  const budCounts: number[] = [];

  for (const sp of SPIKES) {
    const { pts, out } = spikeCurve(sp, steps);
    const side = new THREE.Vector3(-Math.sin(sp.yaw), 0, Math.cos(sp.yaw));
    addTube(spikes, pts, 0.03, 0.009, new THREE.Color(SPIKE), side);
    // Stake: a thin straight rod from the soil up to the arch, clipped to the spike.
    const top = pts[Math.round(steps * 0.5)].clone();
    const stakePts = [0, 1, 2, 3, 4].map((k) =>
      new THREE.Vector3(sp.ox, SOIL_Y, sp.oz).lerp(top.clone().addScaledVector(out, -0.05), k / 4).addScaledVector(side, 0.07),
    );
    addTube(spikes, stakePts, 0.016, 0.011, new THREE.Color(STAKE), out);

    const scales: number[] = [];
    const tan = new THREE.Vector3();
    const point = new THREE.Vector3();
    const inPlane = new THREE.Vector3();
    const at = (u: number) => {
      const fi = u * steps;
      const i0 = Math.min(Math.floor(fi), steps - 1);
      point.lerpVectors(pts[i0], pts[i0 + 1], fi - i0);
      tan.subVectors(pts[i0 + 1], pts[i0]).normalize();
      inPlane.crossVectors(tan, side).normalize();
      if (inPlane.dot(out) + inPlane.y < 0) inPlane.negate();
    };

    for (let b = 0; b < sp.blooms; b++) {
      const w = b / (sp.blooms - 1); // 0 base .. 1 tip
      at(0.24 + 0.62 * w);
      const sgn = b % 2 === 0 ? 1 : -1;
      const S = 0.42 * (1 - 0.48 * w) * (0.95 + r() * 0.1);
      scales.push(S);
      // Bloom faces sideways (alternating) and a little outward/up, stays upright.
      const n = side.clone().multiplyScalar(sgn * 0.85).addScaledVector(inPlane, 0.5 + r() * 0.15).normalize();
      const yv = up.clone().addScaledVector(n, -up.dot(n)).normalize();
      const xv = new THREE.Vector3().crossVectors(yv, n).normalize();
      const origin = point.clone().addScaledVector(n, 0.07 + S * 0.1);
      const basis = new THREE.Matrix4().makeBasis(xv, yv, n).setPosition(origin);
      const tint = new THREE.Color(PETAL_PINK[(r() * PETAL_PINK.length) | 0]).lerp(new THREE.Color("#ffffff"), 0.12 * (1 - w));
      const place = (angle: number, len: number, width: number, z: number, color: THREE.Color) => {
        const m = basis
          .clone()
          .multiply(new THREE.Matrix4().makeTranslation(0, 0, z * S))
          .multiply(new THREE.Matrix4().makeRotationZ(angle - Math.PI / 2 + (r() - 0.5) * 0.08))
          .multiply(new THREE.Matrix4().makeScale(width * S, len * S, S));
        petals.push({ m, color });
      };
      const sepal = tint.clone().lerp(new THREE.Color("#ffffff"), 0.08);
      place(Math.PI / 2, 0.62, 0.42, 0, sepal); // dorsal sepal
      place(Math.PI * 1.2, 0.62, 0.42, 0, sepal); // lateral sepals
      place(Math.PI * 1.8, 0.62, 0.42, 0, sepal);
      place(0, 0.6, 0.95, 0.03, tint); // broad round petals
      place(Math.PI, 0.6, 0.95, 0.03, tint);
      // Lip (small, darker magenta) and the pale centre.
      details.add(
        petalGeo,
        basis
          .clone()
          .multiply(new THREE.Matrix4().makeTranslation(0, -0.04 * S, 0.1 * S))
          .multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2))
          .multiply(new THREE.Matrix4().makeScale(0.4 * S, 0.34 * S, S)),
        new THREE.Color(LIP),
      );
      details.add(
        centreGeo,
        basis.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.02 * S, 0.1 * S)).multiply(new THREE.Matrix4().makeScale(0.1 * S, 0.1 * S, 0.07 * S)),
        new THREE.Color(CENTRE),
      );
    }
    bloomScales.push(scales);
    budCounts.push(sp.buds);

    // Unopened buds at the tip, shrinking.
    for (let k = 0; k < sp.buds; k++) {
      at(0.9 + (0.095 * (k + 1)) / sp.buds);
      const rad = 0.085 * (1 - 0.28 * k);
      const sgn = k % 2 === 0 ? 1 : -1;
      const m = new THREE.Matrix4()
        .makeTranslation(point.x + side.x * sgn * 0.06, point.y + side.y * sgn * 0.06 + 0.02, point.z + side.z * sgn * 0.06)
        .multiply(new THREE.Matrix4().makeScale(rad, rad * 1.35, rad));
      details.add(budGeo, m, new THREE.Color(BUD).lerp(new THREE.Color("#b9c98a"), k / (sp.buds + 1)));
    }
  }

  return { leaves: buildLeaves(), spikes: spikes.build(), petalGeo, petals, details: details.build(), stats: { bloomScales, buds: budCounts } };
}
