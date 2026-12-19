"use client";

/**
 * The home hero's WebGL scene (React Three Fiber, lazy chunk): a procedural parlour palm
 * (Chamaedorea elegans) in a plain matte pot, turning once every ~48 s, with ~250-400 pollen motes
 * that lean toward the mouse, all fading into fog in the page's base green.
 *
 * The palm is built in code, no model or texture files: 13 arching fronds are one merged static
 * mesh of tapering stems, and every paired leaflet along them is one instance of a single
 * InstancedMesh (~440). With the pot, soil, glow sprite and two pollen layers that is ~8 draw calls.
 * (The old spiral of floating leaves was dropped: it competed with the palm's silhouette.)
 *
 * Cost control: frameloop="demand" and a driver that invalidates one frame per animation frame
 * only while the canvas is on screen and the tab is visible; dpr ≤ 1.5 (1 on narrow screens, and
 * dropped to 1 if drei's PerformanceMonitor sees the frame rate decline); no shadows, no textures
 * other than the 64px pollen sprite. Reduced motion never reaches this scene: heroMode() sends it
 * to the still image.
 *
 * Rotation runs on the per-part clock, which starts at STILL_T and is frozen in `still` mode, so
 * the captured still is deterministic. `still` also centres the pointer —
 * scripts/dev/hero-still.mjs renders the static fallback images from exactly this frame.
 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei/core/PerformanceMonitor";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

const BASE = "#0f1a14";
const TERRACOTTA = "#c9734a";
const CREAM = "#f4f1e8";
const LEAF_GREENS = ["#4f9a52", "#5fae68", "#46893f", "#6cb870", "#3f7f48", "#58a35a"];
/** Soil surface height inside the pot. */
const SOIL_Y = 0.88;

/** Scene time (seconds) the static still is captured at, and where the live scene starts. */
export const STILL_T = 6.5;
const MAX_TILT = THREE.MathUtils.degToRad(6);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** One full turn every ~48 s. */
const ROTATION_SPEED = (Math.PI * 2) / 48;
/** Palm angle at t = 0; chosen so the still (t = STILL_T) shows a pleasing, open view. */
const PALM_ANGLE = 0.2;

/** Small deterministic PRNG so the live scene and the rendered still match. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft round sprite for the pollen. */
function dotTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Normalised pointer (-1..1), shared by the camera rig and the pollen. Centred in still mode. */
type PointerRef = { current: { x: number; y: number } };

/** Composition: the plant sits right of the headline on wide frames, centred and high on tall ones. */
function useLayout() {
  const { width, height } = useThree((s) => s.size);
  const aspect = width / Math.max(height, 1);
  return aspect >= 1.1
    ? { x: Math.min(2.3, 0.9 + (aspect - 1.1) * 2), y: -1.55, scale: 1.0 }
    : { x: 0, y: -0.1, scale: Math.min(0.78, aspect * 1.45) };
}

function Pot() {
  const geo = useMemo(() => {
    // Plain tapered nursery pot with a slim rolled rim; smooth-shaded, matte.
    const profile = [
      [0.001, 0],
      [0.52, 0],
      [0.56, 0.05],
      [0.72, 1.0],
      [0.78, 1.02],
      [0.8, 1.1],
      [0.74, 1.12],
      [0.72, 1.05],
    ].map(([x, y]) => new THREE.Vector2(x * 0.8, y * 0.85));
    return new THREE.LatheGeometry(profile, 36);
  }, []);
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color={TERRACOTTA} roughness={0.9} metalness={0} />
      </mesh>
      <mesh position={[0, SOIL_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.58, 28]} />
        <meshStandardMaterial color="#2c2018" roughness={1} />
      </mesh>
    </group>
  );
}

type Frond = { yaw: number; len: number; theta0: number; theta1: number; ox: number; oz: number; seed: number };

/** Frond layout: 13 stems from one pot, tall and upright in the middle, shorter and more arching outside. */
function makeFronds(): Frond[] {
  const r = rng(7);
  const n = 13;
  return Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1); // 0 = inner/tall, 1 = outer/short
    const yaw = i * GOLDEN + (r() - 0.5) * 0.35;
    const rad = 0.03 + k * 0.17;
    return {
      yaw,
      len: 2.7 - k * 0.8 + (r() - 0.5) * 0.3,
      theta0: 0.04 + k * 0.28 + r() * 0.08,
      theta1: 0.85 + k * 1.2 + (r() - 0.5) * 0.25,
      ox: Math.cos(yaw + 1.3) * rad,
      oz: Math.sin(yaw + 1.3) * rad,
      seed: i,
    };
  });
}

/** Centre-line of a frond: starts upright and bends outward and down, like an arching palm leaf. */
function frondCurve(f: Frond, steps: number) {
  const pts: THREE.Vector3[] = [];
  const out = new THREE.Vector3(Math.cos(f.yaw), 0, Math.sin(f.yaw));
  const p = new THREE.Vector3(f.ox, SOIL_Y, f.oz);
  pts.push(p.clone());
  const ds = f.len / steps;
  for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) / steps;
    const theta = f.theta0 + (f.theta1 - f.theta0) * Math.pow(u, 1.7);
    p.addScaledVector(out, Math.sin(theta) * ds);
    p.y += Math.cos(theta) * ds;
    pts.push(p.clone());
  }
  return { pts, out };
}

/** One merged mesh for every stem + rachis: tapering 5-sided tubes (a single draw call). */
function buildStems(fronds: Frond[], steps: number): THREE.BufferGeometry {
  const sides = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  const t = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const f of fronds) {
    const { pts } = frondCurve(f, steps);
    const base = pos.length / 3;
    pts.forEach((c, i) => {
      t.subVectors(pts[Math.min(i + 1, steps)], pts[Math.max(i - 1, 0)]).normalize();
      a.set(-Math.sin(f.yaw), 0, Math.cos(f.yaw)); // sideways, perpendicular to the frond plane
      b.crossVectors(t, a).normalize(); // in-plane normal
      const rad = 0.026 * (1 - i / steps) + 0.007;
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        pos.push(
          c.x + (a.x * Math.cos(ang) + b.x * Math.sin(ang)) * rad,
          c.y + (a.y * Math.cos(ang) + b.y * Math.sin(ang)) * rad,
          c.z + (a.z * Math.cos(ang) + b.z * Math.sin(ang)) * rad,
        );
      }
    });
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < sides; k++) {
        const k2 = (k + 1) % sides;
        const v0 = base + i * sides + k;
        const v1 = base + i * sides + k2;
        const v2 = base + (i + 1) * sides + k;
        const v3 = base + (i + 1) * sides + k2;
        idx.push(v0, v2, v1, v1, v2, v3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * One narrow leaflet, 1 unit long along +Y, width along X: lanceolate (widest near the base,
 * pointed tip), folded along the midrib toward +Z and flexed back at the tip like a real pinna.
 */
function leafletGeometry(rows = 5, width = 0.11): THREE.BufferGeometry {
  const pts: THREE.Vector3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const s = i / rows;
    const w = width * Math.sin(Math.PI * Math.pow(Math.min(s * 0.98 + 0.02, 1), 0.62)) * (1 - 0.3 * s);
    const bend = -0.16 * s * s;
    pts.push([new THREE.Vector3(-w, s, bend - w * 0.5), new THREE.Vector3(0, s, bend + w * 0.12), new THREE.Vector3(w, s, bend - w * 0.5)]);
  }
  const pos: number[] = [];
  const push = (...v: THREE.Vector3[]) => v.forEach((p) => pos.push(p.x, p.y, p.z));
  for (let i = 0; i < rows; i++) {
    const [a0, b0, c0] = pts[i];
    const [a1, b1, c1] = pts[i + 1];
    push(a0, b0, a1, b0, b1, a1, b0, c0, b1, c0, c1, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

type Leaflet = { m: THREE.Matrix4; color: THREE.Color };

/** Places paired leaflets along every frond's upper two thirds, longest mid-frond, tapering to the tip. */
function buildLeaflets(fronds: Frond[], steps: number): Leaflet[] {
  const out: Leaflet[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const xax = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const pos = new THREE.Vector3();
  for (const f of fronds) {
    const r = rng(100 + f.seed);
    const { pts } = frondCurve(f, steps);
    const pairs = Math.round(15 + (f.len / 2.7) * 9);
    const lmax = 0.4 + (f.len / 2.7) * 0.14;
    for (let j = 0; j <= pairs; j++) {
      const w = j / pairs; // 0 at the first pair, 1 at the tip
      const u = 0.3 + 0.7 * w;
      const fi = u * steps;
      const i0 = Math.min(Math.floor(fi), steps - 1);
      pos.lerpVectors(pts[i0], pts[i0 + 1], fi - i0);
      tan.subVectors(pts[i0 + 1], pts[i0]).normalize();
      side.set(-Math.sin(f.yaw), 0, Math.cos(f.yaw));
      const len = lmax * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(0.12 + 0.8 * w, 1))) * (1 - 0.5 * w * w * w);
      const tip = j === pairs;
      for (const sgn of tip ? [0] : [-1, 1]) {
        const spread = THREE.MathUtils.lerp(1.15, 0.6, w) + (r() - 0.5) * 0.18; // angle off the rachis, rad
        dir.copy(tan).multiplyScalar(Math.cos(spread)).addScaledVector(side, sgn * Math.sin(spread));
        if (tip) dir.copy(tan);
        dir.y -= 0.25 + 0.2 * w; // leaflets hang slightly
        dir.normalize();
        nrm.copy(up).addScaledVector(dir, -up.dot(dir));
        if (nrm.lengthSq() < 1e-4) nrm.set(0, 0, 1);
        nrm.normalize();
        xax.crossVectors(dir, nrm).normalize();
        const m = new THREE.Matrix4().makeBasis(xax, dir, nrm);
        m.multiply(new THREE.Matrix4().makeRotationY((r() - 0.5) * 0.35)); // roll about the leaflet's axis
        const l = len * (0.9 + r() * 0.2) * (tip ? 0.8 : 1);
        m.scale(new THREE.Vector3(l * (0.9 + r() * 0.25) * 2.3, l, l));
        m.setPosition(pos);
        out.push({ m, color: new THREE.Color(LEAF_GREENS[(r() * LEAF_GREENS.length) | 0]) });
      }
    }
  }
  return out;
}

/** The potted parlour palm: merged stems + instanced leaflets, turning slowly about the pot's axis. */
function Palm({ clock }: { clock: (d: number) => number }) {
  const group = useRef<THREE.Group>(null);
  const leaves = useRef<THREE.InstancedMesh>(null);
  const model = useMemo(() => {
    const fronds = makeFronds();
    const steps = 22;
    return { stems: buildStems(fronds, steps), leaflets: buildLeaflets(fronds, steps), leafGeo: leafletGeometry() };
  }, []);

  useEffect(() => {
    const mesh = leaves.current!;
    model.leaflets.forEach((l, i) => {
      mesh.setMatrixAt(i, l.m);
      mesh.setColorAt(i, l.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }, [model]);

  useFrame((_, delta) => {
    const t = clock(delta);
    const g = group.current;
    if (!g) return;
    g.rotation.y = PALM_ANGLE + t * ROTATION_SPEED;
    // Barely-there sway of the whole crown, as if in a draught.
    g.rotation.z = Math.sin(t * 0.5) * 0.012;
    g.rotation.x = Math.sin(t * 0.37 + 1) * 0.01;
  });

  return (
    <group ref={group}>
      <mesh geometry={model.stems}>
        <meshStandardMaterial color="#6f9f4f" roughness={0.85} emissive="#1f4a26" emissiveIntensity={0.6} />
      </mesh>
      <instancedMesh ref={leaves} args={[model.leafGeo, undefined, model.leaflets.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.6} side={THREE.DoubleSide} flatShading emissive="#1f4a26" emissiveIntensity={0.9} />
      </instancedMesh>
    </group>
  );
}

/** A soft leaf-green glow behind the plant, so it reads against the dark ground. */
function Glow() {
  const tex = useMemo(() => dotTexture(), []);
  return (
    <sprite position={[0, 1.7, -2.5]} scale={[7.5, 7.5, 1]}>
      <spriteMaterial map={tex} color="#2f6b3c" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
    </sprite>
  );
}

/** ~400 pollen motes rising slowly, additive and fogged; the cloud leans toward the pointer. */
function Pollen({
  clock,
  pointer,
  count,
  size,
  opacity,
  seed,
  follow = 1,
}: {
  clock: (d: number) => number;
  pointer: PointerRef;
  count: number;
  size: number;
  opacity: number;
  seed: number;
  follow?: number;
}) {
  const points = useRef<THREE.Points>(null);
  const tex = useMemo(() => dotTexture(), []);
  const { base, speed, phase } = useMemo(() => {
    const r = rng(seed);
    const base = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      base[i * 3] = (r() - 0.5) * 13;
      base[i * 3 + 1] = r() * 8;
      base[i * 3 + 2] = -6 + r() * 9.5;
      speed[i] = 0.05 + r() * 0.16;
      phase[i] = r() * Math.PI * 2;
    }
    return { base, speed, phase };
  }, [count, seed]);
  const positions = useMemo(() => new Float32Array(count * 3), [count]);

  useFrame((_, delta) => {
    const t = clock(delta);
    for (let i = 0; i < count; i++) {
      const y = (base[i * 3 + 1] + t * speed[i]) % 8;
      positions[i * 3] = base[i * 3] + Math.sin(t * 0.35 + phase[i]) * 0.25;
      positions[i * 3 + 1] = y - 3.4;
      positions[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.3 + phase[i]) * 0.2;
    }
    const p = points.current!;
    (p.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    // The cloud follows the mouse with damping.
    const k = 1 - Math.exp(-2.2 * Math.min(delta, 0.1));
    p.position.x += (pointer.current.x * 0.9 * follow - p.position.x) * k;
    p.position.y += (pointer.current.y * 0.5 * follow - p.position.y) * k;
  });

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={tex}
        color={CREAM}
        size={size}
        sizeAttenuation
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Camera tilt/parallax: up to ±6° toward the pointer, damped. */
function Rig({ pointer }: { pointer: PointerRef }) {
  const camera = useThree((s) => s.camera);
  const look = useMemo(() => new THREE.Vector3(0, 0.15, 0), []);
  const cur = useRef({ yaw: 0, pitch: 0 });
  useFrame((_, delta) => {
    const d = Math.min(delta, 0.1);
    cur.current.yaw = THREE.MathUtils.damp(cur.current.yaw, pointer.current.x * MAX_TILT, 2.6, d);
    cur.current.pitch = THREE.MathUtils.damp(cur.current.pitch, pointer.current.y * MAX_TILT, 2.6, d);
    const r = 9.4;
    const pitch = 0.1 + cur.current.pitch;
    camera.position.set(
      look.x + Math.sin(cur.current.yaw) * Math.cos(pitch) * r,
      look.y + Math.sin(pitch) * r,
      look.z + Math.cos(cur.current.yaw) * Math.cos(pitch) * r,
    );
    camera.lookAt(look);
  });
  return null;
}

/**
 * Demand-mode driver: one invalidate per animation frame while the canvas is on screen and the
 * tab visible; nothing at all otherwise (the GPU idles). Reports readiness after a few frames.
 */
function Driver({ still, onReady }: { still: boolean; onReady?: () => void }) {
  const { gl, invalidate } = useThree();
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    if (frames.current === 3) onReady?.();
  });
  useEffect(() => {
    let inView = true;
    let raf = 0;
    const visible = () => document.visibilityState === "visible";
    const loop = () => {
      raf = 0;
      if (!inView || !visible()) return;
      invalidate();
      if (!still || frames.current < 4) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (inView) kick();
    });
    io.observe(gl.domElement);
    document.addEventListener("visibilitychange", kick);
    kick();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", kick);
    };
  }, [gl, invalidate, still]);
  return null;
}

function Composition({ clock, pointer }: { clock: () => (d: number) => number; pointer: PointerRef }) {
  const layout = useLayout();
  const narrow = useThree((s) => s.size.width) < 768;
  // One clock per animated part, all starting at STILL_T and advancing with the same deltas.
  const [palmClock, pollenClock, bokehClock] = useMemo(() => [clock(), clock(), clock()], [clock]);
  return (
    <>
      <group position={[layout.x, layout.y, 0]} scale={layout.scale}>
        <Glow />
        <Pot />
        <Palm clock={palmClock} />
      </group>
      {/* up to ~400 motes (fewer on phones) in two layers: fine pollen, and a few larger soft ones that read as bokeh. */}
      <Pollen clock={pollenClock} pointer={pointer} count={narrow ? 140 : 320} size={0.085} opacity={0.9} seed={1234} />
      <Pollen clock={bokehClock} pointer={pointer} count={narrow ? 30 : 80} size={0.2} opacity={0.32} seed={99} follow={1.6} />
    </>
  );
}

export default function Scene({
  still = false,
  onReady,
  onContextLost,
}: {
  still?: boolean;
  onReady?: () => void;
  /** The GPU dropped the context (driver reset, memory pressure): the stage falls back to the still. */
  onContextLost?: () => void;
}) {
  const pointer = useRef({ x: 0, y: 0 });
  const [dpr, setDpr] = useState(() => (window.innerWidth < 768 ? 1 : 1.5));

  useEffect(() => {
    if (still) return;
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [still]);

  // Clocks are created per part; in still mode they never advance.
  const makeClock = useMemo(() => {
    return () => {
      let t = STILL_T;
      return (delta: number) => {
        if (!still) t += Math.min(delta, 1 / 20);
        return t;
      };
    };
  }, [still]);

  return (
    <Canvas
      frameloop="demand"
      dpr={still ? 1 : [1, dpr]}
      shadows={false}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: still }}
      camera={{ fov: 32, near: 0.1, far: 40, position: [0, 1, 9.4] }}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0 }}
      onCreated={({ gl }) => {
        // Capture/measurement builds only: lets dev scripts read renderer.info (draw calls).
        if (process.env.NEXT_PUBLIC_HERO_CAPTURE === "1") (window as unknown as { __heroGL?: THREE.WebGLRenderer }).__heroGL = gl;
        gl.domElement.addEventListener("webglcontextlost", () => onContextLost?.(), { once: true });
      }}
    >
      <color attach="background" args={[BASE]} />
      <fog attach="fog" args={[BASE, 7.5, 17]} />
      <hemisphereLight args={["#f4f1e8", "#3a6a48", 1.25]} />
      <directionalLight position={[-3, 2, 8]} intensity={0.9} color="#f4f1e8" />
      <directionalLight position={[4, 6, 5]} intensity={2.1} color="#ffe9cf" />
      <directionalLight position={[-5, 3, -4]} intensity={1.4} color="#7bc67b" />
      <Rig pointer={pointer} />
      <Composition clock={makeClock} pointer={pointer} />
      <Driver still={still} onReady={onReady} />
      {still ? null : <PerformanceMonitor onDecline={() => setDpr(1)} />}
    </Canvas>
  );
}
