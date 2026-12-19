"use client";

/**
 * The home hero's WebGL scene (React Three Fiber, lazy chunk): a low-poly terracotta pot with a
 * leafy plant turning slowly, ~30 instanced leaves drifting round it in a spiral and ~400 pollen
 * motes that lean toward the mouse, all fading into fog in the page's base green.
 *
 * Cost control: frameloop="demand" and a driver that invalidates one frame per animation frame
 * only while the canvas is on screen and the tab is visible; dpr ≤ 1.5 (dropped to 1 if drei's
 * PerformanceMonitor sees the frame rate decline); no shadows; three draw calls for the foliage.
 *
 * `still` freezes the scene at STILL_T with a centred pointer — scripts/dev/hero-still.mjs renders
 * the static fallback images from exactly this frame.
 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei/core/PerformanceMonitor";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

const BASE = "#0f1a14";
const TERRACOTTA = "#c9734a";
const CREAM = "#f4f1e8";
const GREENS = ["#7bc67b", "#5fae68", "#8fd18a", "#4c955a", "#a6dc9b", "#69b874"];

/** Scene time (seconds) the static still is captured at, and where the live scene starts. */
export const STILL_T = 6.5;
const MAX_TILT = THREE.MathUtils.degToRad(6);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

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

/**
 * Low-poly leaf, 1 unit long along +Y, width along X: a raised midrib (toward +Z) and a bend
 * toward -Z, so oriented with +Z up it arches and droops like a real leaf. Flat-shaded.
 */
function leafGeometry(rows = 7, width = 0.19, bendBy = 0.42): THREE.BufferGeometry {
  const pts: THREE.Vector3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const s = i / rows;
    const w = Math.pow(Math.sin(Math.PI * Math.min(s * 1.04, 1)), 0.85) * width * (1 - 0.25 * s);
    const bend = -bendBy * s * s;
    pts.push([new THREE.Vector3(-w, s, bend - w * 0.15), new THREE.Vector3(0, s, bend + w * 0.22), new THREE.Vector3(w, s, bend - w * 0.15)]);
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

export type Framing = "default" | "box";
const BOX_LAYOUT = { x: 0, y: -1.45, scale: 0.98 };
/** Floating leaves are scaled down in box framing so none is cut off at the frame edge. */
const BOX_LEAF_SCALE = 0.5;

/** Composition: the plant sits right of the headline on wide frames, centred and high on tall ones. */
function useLayout(framing: Framing) {
  const { width, height } = useThree((s) => s.size);
  const aspect = width / Math.max(height, 1);
  // Capture-only framing for the phone still: pot and plant centred, filling the 4:5 box.
  if (framing === "box") return BOX_LAYOUT;
  return aspect >= 1.1
    ? { x: Math.min(2.3, 0.9 + (aspect - 1.1) * 2), y: -1.45, scale: 0.92 }
    : { x: 0, y: 0.5, scale: 0.6 };
}

function Pot() {
  const geo = useMemo(() => {
    const profile = [
      [0.001, 0],
      [0.5, 0],
      [0.56, 0.08],
      [0.74, 0.92],
      [0.86, 0.95],
      [0.88, 1.16],
      [0.79, 1.18],
      [0.76, 1.08],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(profile, 9);
  }, []);
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color={TERRACOTTA} roughness={0.82} metalness={0} flatShading />
      </mesh>
      <mesh position={[0, 1.07, 0]} rotation={[0, Math.PI / 9, 0]}>
        <cylinderGeometry args={[0.76, 0.76, 0.03, 9]} />
        <meshStandardMaterial color="#2c2018" roughness={1} flatShading />
      </mesh>
    </group>
  );
}

type PlantLeaf = { yaw: number; pitch: number; len: number; roll: number; phase: number };

/** Basis that points a leaf's +Y along (yaw, pitch) with its face (+Z) turned up, so it arches outward. */
function leafBasis(m: THREE.Matrix4, yaw: number, pitch: number, roll: number) {
  const y = new THREE.Vector3(Math.sin(pitch) * Math.cos(yaw), Math.cos(pitch), Math.sin(pitch) * Math.sin(yaw));
  const z = new THREE.Vector3(-Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw));
  z.applyAxisAngle(y, roll);
  const x = new THREE.Vector3().crossVectors(y, z);
  return m.makeBasis(x, y, z);
}

/** The potted plant: a fan of stems and arching leaves (two instanced meshes) swaying gently. */
function Plant({ clock }: { clock: (d: number) => number }) {
  const group = useRef<THREE.Group>(null);
  const leaves = useRef<THREE.InstancedMesh>(null);
  const stems = useRef<THREE.InstancedMesh>(null);
  const leafGeo = useMemo(() => leafGeometry(8, 0.2, 0.5), []);
  const items = useMemo<PlantLeaf[]>(() => {
    const r = rng(11);
    const n = 23;
    return Array.from({ length: n }, (_, i) => {
      const k = i / (n - 1); // 0 = inner, upright; 1 = outer, arching
      return {
        yaw: i * GOLDEN + (r() - 0.5) * 0.3,
        pitch: 0.08 + k * 0.95 + (r() - 0.5) * 0.12,
        len: 1.55 - k * 0.35 + (r() - 0.5) * 0.25,
        roll: (r() - 0.5) * 0.7,
        phase: r() * Math.PI * 2,
      };
    });
  }, []);

  useEffect(() => {
    const c = new THREE.Color();
    items.forEach((_, i) => {
      leaves.current!.setColorAt(i, c.set(GREENS[i % GREENS.length]));
      stems.current!.setColorAt(i, c.set("#5a9a55"));
    });
    leaves.current!.instanceColor!.needsUpdate = true;
    stems.current!.instanceColor!.needsUpdate = true;
  }, [items]);

  const m = useMemo(() => ({ mat: new THREE.Matrix4(), basis: new THREE.Matrix4(), dir: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), p: new THREE.Vector3() }), []);

  useFrame((_, delta) => {
    const t = clock(delta);
    if (group.current) group.current.rotation.y = t * 0.16;
    items.forEach((it, i) => {
      const pitch = it.pitch + Math.sin(t * 0.8 + it.phase) * 0.035;
      const stemLen = 0.25 + it.len * 0.42;
      m.dir.set(Math.sin(pitch * 0.8) * Math.cos(it.yaw), Math.cos(pitch * 0.8), Math.sin(pitch * 0.8) * Math.sin(it.yaw));
      // Stem: a thin cylinder from the soil along a slightly steeper line than its leaf.
      m.q.setFromUnitVectors(m.up, m.dir);
      m.p.copy(m.dir).multiplyScalar(stemLen / 2);
      m.p.y += 1.06;
      m.mat.compose(m.p, m.q, m.s.set(1, stemLen, 1));
      stems.current!.setMatrixAt(i, m.mat);
      // Leaf at the stem tip, arching outward.
      m.p.copy(m.dir).multiplyScalar(stemLen);
      m.p.y += 1.06;
      leafBasis(m.basis, it.yaw, pitch + 0.2, it.roll);
      m.mat.makeScale(it.len, it.len, it.len).premultiply(m.basis).setPosition(m.p);
      leaves.current!.setMatrixAt(i, m.mat);
    });
    leaves.current!.instanceMatrix.needsUpdate = true;
    stems.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <group ref={group}>
      <instancedMesh ref={stems} args={[undefined, undefined, items.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.014, 0.024, 1, 4, 1]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[leafGeo, undefined, items.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.55} side={THREE.DoubleSide} flatShading />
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

type Floater = { angle: number; radius: number; y0: number; speed: number; spin: THREE.Vector3; scale: number; phase: number };

/** ~30 instanced leaves drifting up round the plant in a slow spiral, shrinking in and out at the ends. */
function FloatingLeaves({ clock, count = 30 }: { clock: (d: number) => number; count?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => leafGeometry(4, 0.3, 0.3), []);
  const items = useMemo<Floater[]>(() => {
    const r = rng(42);
    return Array.from({ length: count }, (_, i) => ({
      angle: i * GOLDEN * 2.3,
      radius: 1.7 + r() * 2.6,
      y0: r(),
      speed: 0.05 + r() * 0.07,
      spin: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9),
      scale: 0.2 + r() * 0.2,
      phase: r() * Math.PI * 2,
    }));
  }, [count]);
  const obj = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const c = new THREE.Color();
    items.forEach((_, i) => mesh.current!.setColorAt(i, c.set(GREENS[(i * 5) % GREENS.length])));
    mesh.current!.instanceColor!.needsUpdate = true;
  }, [items]);

  useFrame((_, delta) => {
    const t = clock(delta);
    const H = 6.2;
    items.forEach((it, i) => {
      const a = it.angle + t * it.speed;
      const u = (it.y0 + t * 0.018 * (1 + it.speed * 4)) % 1; // 0..1 up the spiral
      const ends = THREE.MathUtils.smoothstep(u, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(u, 0.86, 1));
      obj.position.set(Math.cos(a) * it.radius, -1.4 + u * H + Math.sin(t * 0.6 + it.phase) * 0.12, Math.sin(a) * it.radius * 0.8);
      obj.rotation.set(it.phase + t * it.spin.x, t * it.spin.y + a, t * it.spin.z + 0.6);
      obj.scale.setScalar(it.scale * Math.max(ends, 0.001));
      obj.updateMatrix();
      mesh.current!.setMatrixAt(i, obj.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geo, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial roughness={0.6} side={THREE.DoubleSide} flatShading />
    </instancedMesh>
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
function Driver({ still, onReady, minFrameMs = 0 }: { still: boolean; onReady?: () => void; minFrameMs?: number }) {
  const { gl, invalidate } = useThree();
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    if (frames.current === 3) onReady?.();
  });
  useEffect(() => {
    let inView = true;
    let raf = 0;
    let last = 0;
    const visible = () => document.visibilityState === "visible";
    const loop = () => {
      raf = 0;
      if (!inView || !visible()) return;
      // Box mode caps the redraw at ~30 fps (the turn is slow, so it looks identical and costs half the battery).
      const now = performance.now();
      if (still || minFrameMs === 0 || now - last >= minFrameMs) {
        last = now;
        invalidate();
      }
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
  }, [gl, invalidate, still, minFrameMs]);
  return null;
}

function Composition({ clock, pointer, framing }: { clock: () => (d: number) => number; pointer: PointerRef; framing: Framing }) {
  const layout = useLayout(framing);
  // One clock per animated part, all starting at STILL_T and advancing with the same deltas.
  const [plantClock, leafClock, pollenClock, bokehClock] = useMemo(() => [clock(), clock(), clock(), clock()], [clock]);
  return (
    <>
      <group position={[layout.x, layout.y, 0]} scale={layout.scale}>
        <Glow />
        <Pot />
        <Plant clock={plantClock} />
      </group>
      <group position={[layout.x * 0.7, layout.y, 0]} scale={framing === "box" ? layout.scale * BOX_LEAF_SCALE : layout.scale}>
        <FloatingLeaves clock={leafClock} />
      </group>
      {/* ~400 motes in two layers: fine pollen, and a few larger soft ones that read as bokeh. */}
      <Pollen clock={pollenClock} pointer={pointer} count={framing === "box" ? Math.round(320 / 4) : 320} size={0.085} opacity={0.9} seed={1234} />
      <Pollen clock={bokehClock} pointer={pointer} count={framing === "box" ? Math.round(80 / 4) : 80} size={0.2} opacity={0.32} seed={99} follow={1.6} />
    </>
  );
}

export default function Scene({
  still = false,
  framing = "default",
  onReady,
  onContextLost,
  parallax = true,
  onFallback,
}: {
  still?: boolean;
  framing?: Framing;
  onReady?: () => void;
  /** The GPU dropped the context (driver reset, memory pressure): the stage falls back to the still. */
  onContextLost?: () => void;
  /** Follow the pointer (camera tilt + pollen). Off in the phone box: no jumping on tap or scroll. */
  parallax?: boolean;
  /** Box mode only: the frame rate kept declining even at dpr 1, so the stage returns to the still. */
  onFallback?: () => void;
}) {
  const pointer = useRef({ x: 0, y: 0 });
  const box = framing === "box";
  const [dpr, setDpr] = useState(box ? 2 : 1.5);
  const declines = useRef(0);

  useEffect(() => {
    if (still || !parallax) return;
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [still, parallax]);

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
      gl={{ antialias: true, alpha: false, powerPreference: box ? "default" : "high-performance", preserveDrawingBuffer: still }}
      camera={{ fov: 32, near: 0.1, far: 40, position: [0, 1, 9.4] }}
      aria-hidden="true"
      style={{ position: "absolute", inset: 0 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", () => onContextLost?.(), { once: true });
      }}
    >
      <color attach="background" args={[BASE]} />
      <fog attach="fog" args={[BASE, 7.5, 17]} />
      <hemisphereLight args={["#f4f1e8", "#1d3a26", 1.25]} />
      <directionalLight position={[-3, 2, 8]} intensity={0.9} color="#f4f1e8" />
      <directionalLight position={[4, 6, 5]} intensity={2.1} color="#ffe9cf" />
      <directionalLight position={[-5, 3, -4]} intensity={1.4} color="#7bc67b" />
      <Rig pointer={pointer} />
      <Composition clock={makeClock} pointer={pointer} framing={framing} />
      <Driver still={still} onReady={onReady} minFrameMs={box && !still ? 30 : 0} />
      {still ? null : box ? (
        // Bounds below 30 fps so the 30 fps cap (and iOS Low Power Mode) never counts as a decline.
        <PerformanceMonitor
          bounds={() => [20, 29]}
          onDecline={() => {
            declines.current++;
            if (declines.current === 1) setDpr(1);
            else onFallback?.();
          }}
        />
      ) : (
        <PerformanceMonitor onDecline={() => setDpr(1)} />
      )}
    </Canvas>
  );
}
