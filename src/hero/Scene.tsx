"use client";

/**
 * The home hero's WebGL scene (React Three Fiber, lazy chunk): a procedural moth orchid
 * (Phalaenopsis) in an off-white pot, turning once every ~48 s, with ~250-400 pollen motes
 * that lean toward the mouse, all fading into fog in the page's base green.
 *
 * The orchid is built in code (see orchid.ts), no model or texture files: leaves, spikes and
 * stakes, and small details (lips, centres, buds) are three merged static meshes, and every
 * sepal and petal is one instance of a single InstancedMesh. With the pot, soil, glow sprite and
 * two pollen layers that is 9 draw calls.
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
import { buildOrchid, rng, SOIL_Y } from "./orchid";

const BASE = "#0f1a14";
const POT = "#ece6da";
const CREAM = "#f4f1e8";

/** Scene time (seconds) the static still is captured at, and where the live scene starts. */
export const STILL_T = 6.5;
const MAX_TILT = THREE.MathUtils.degToRad(6);
/** One full turn every ~48 s. */
const ROTATION_SPEED = (Math.PI * 2) / 48;
/** Orchid angle at t = 0; chosen so the still (t = STILL_T) turns the blooms toward the camera. */
const ORCHID_ANGLE = 0.2;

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
    ? { x: Math.min(2.45, 0.9 + (aspect - 1.1) * 2.3), y: -1.55, scale: 1.08 }
    : { x: 0, y: -0.1, scale: Math.min(0.78, aspect * 1.3) };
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
        <meshStandardMaterial color={POT} roughness={0.85} metalness={0} />
      </mesh>
      <mesh position={[0, SOIL_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.58, 28]} />
        <meshStandardMaterial color="#3b2a1e" roughness={1} />
      </mesh>
    </group>
  );
}

/** The potted moth orchid: merged leaves/spikes/details + instanced petals, turning slowly about the pot's axis. */
function Orchid({ clock }: { clock: (d: number) => number }) {
  const group = useRef<THREE.Group>(null);
  const petals = useRef<THREE.InstancedMesh>(null);
  const model = useMemo(() => buildOrchid(), []);

  useEffect(() => {
    const mesh = petals.current!;
    model.petals.forEach((p, i) => {
      mesh.setMatrixAt(i, p.m);
      mesh.setColorAt(i, p.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }, [model]);

  useFrame((_, delta) => {
    const t = clock(delta);
    const g = group.current;
    if (!g) return;
    g.rotation.y = ORCHID_ANGLE + t * ROTATION_SPEED;
    // Barely-there sway of the whole plant, as if in a draught.
    g.rotation.z = Math.sin(t * 0.5) * 0.012;
    g.rotation.x = Math.sin(t * 0.37 + 1) * 0.01;
  });

  return (
    <group ref={group}>
      {/* Glossy dark leaves; the green emissive tint keeps undersides from going black. */}
      <mesh geometry={model.leaves}>
        <meshStandardMaterial vertexColors roughness={0.32} side={THREE.DoubleSide} emissive="#1f4a26" emissiveIntensity={0.6} />
      </mesh>
      <mesh geometry={model.spikes}>
        <meshStandardMaterial vertexColors roughness={0.8} emissive="#3a4a20" emissiveIntensity={0.5} />
      </mesh>
      {/* Thin petals: DoubleSide plus a pink emissive so back-facing ones never turn black. */}
      <instancedMesh ref={petals} args={[model.petalGeo, undefined, model.petals.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.55} side={THREE.DoubleSide} emissive="#e46aa3" emissiveIntensity={0.2} />
      </instancedMesh>
      <mesh geometry={model.details}>
        <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} emissive="#e46aa3" emissiveIntensity={0.15} />
      </mesh>
    </group>
  );
}

/** A soft rose glow behind the plant, so it reads against the dark ground. */
function Glow() {
  const tex = useMemo(() => dotTexture(), []);
  return (
    <sprite position={[0, 1.7, -2.5]} scale={[7.5, 7.5, 1]}>
      <spriteMaterial map={tex} color="#5a3550" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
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
  const [orchidClock, pollenClock, bokehClock] = useMemo(() => [clock(), clock(), clock()], [clock]);
  return (
    <>
      <group position={[layout.x, layout.y, 0]} scale={layout.scale}>
        <Glow />
        <Pot />
        <Orchid clock={orchidClock} />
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
      <hemisphereLight args={["#f4f1e8", "#8a7a78", 1.25]} />
      <directionalLight position={[-3, 2, 8]} intensity={0.9} color="#f4f1e8" />
      <directionalLight position={[4, 6, 5]} intensity={2.1} color="#ffe9cf" />
      <directionalLight position={[-5, 3, -4]} intensity={1.2} color="#ffd9e6" />
      <Rig pointer={pointer} />
      <Composition clock={makeClock} pointer={pointer} />
      <Driver still={still} onReady={onReady} />
      {still ? null : <PerformanceMonitor onDecline={() => setDpr(1)} />}
    </Canvas>
  );
}
