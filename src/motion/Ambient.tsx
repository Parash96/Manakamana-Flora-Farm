"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { stripLang } from "@/i18n/paths";
import { canvasDpr, fitToLevel, particleCount, repel, spawnParticle, textDim, type AmbientLevel, type Box, type Kind, type Particle } from "./ambientMath";
import { getAmbientLevel, onAmbientLevel } from "./ambientBus";
import { ambientAllowed } from "./prefs";

/** Brand palette: blossom pinks and coral, leaf greens, warm pollen. */
const COLOURS: Record<Kind, string[]> = {
  petal: ["#f2a7b8", "#f08c74", "#f7d9c4", "#d98a62"],
  leaf: ["#9be39a", "#74cf80", "#c2eeb2"],
  pollen: ["#f4d27a", "#f4f1e8"],
};
const SPRITE = 64; // sprite edge in CSS px, drawn scaled to each particle's size

/** One pre-rendered sprite per kind and tone, so each frame is just drawImage calls. */
function makeSprites(dpr: number): Record<Kind, HTMLCanvasElement[]> {
  const px = Math.round(SPRITE * dpr);
  const make = (draw: (g: CanvasRenderingContext2D, colour: string) => void, colour: string) => {
    const c = document.createElement("canvas");
    c.width = c.height = px;
    const g = c.getContext("2d")!;
    g.scale(px / SPRITE, px / SPRITE);
    g.translate(SPRITE / 2, SPRITE / 2);
    draw(g, colour);
    return c;
  };
  const petal = (g: CanvasRenderingContext2D, colour: string) => {
    // A rounded blossom petal with a notch at the tip and a pale base.
    const grad = g.createLinearGradient(0, -28, 0, 26);
    grad.addColorStop(0, colour);
    grad.addColorStop(1, "rgba(255,248,240,0.85)");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 26);
    g.bezierCurveTo(-24, 8, -20, -26, -5, -28);
    g.quadraticCurveTo(0, -22, 5, -28);
    g.bezierCurveTo(20, -26, 24, 8, 0, 26);
    g.fill();
  };
  const leaf = (g: CanvasRenderingContext2D, colour: string) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(0, -30);
    g.bezierCurveTo(18, -16, 16, 16, 0, 30);
    g.bezierCurveTo(-16, 16, -18, -16, 0, -30);
    g.fill();
    // A pale rim and vein keep the leaf readable on the dark green background.
    g.strokeStyle = "rgba(240,255,232,0.4)";
    g.lineWidth = 1.4;
    g.stroke();
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(0, -24);
    g.lineTo(0, 30);
    g.stroke();
  };
  const pollen = (g: CanvasRenderingContext2D, colour: string) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    grad.addColorStop(0, colour);
    grad.addColorStop(0.35, colour);
    grad.addColorStop(1, "rgba(244,210,122,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, 30, 0, Math.PI * 2);
    g.fill();
  };
  return {
    petal: COLOURS.petal.map((c) => make(petal, c)),
    leaf: COLOURS.leaf.map((c) => make(leaf, c)),
    pollen: COLOURS.pollen.map((c) => make(pollen, c)),
  };
}

/** Default level for a route: forms are quiet, home is rich, other pages are sparse. */
function levelForPath(pathname: string): AmbientLevel {
  const page = stripLang(pathname);
  if (page === "/") return "home";
  if (/^\/(checkout|contact|cart)(\/|$)/.test(page)) return "quiet";
  return "page";
}

/**
 * Site-wide background of drifting petals, leaves and pollen, behind every public page.
 *
 * - One fixed Canvas 2D layer under the content (z-index -1, pointer-events none, aria-hidden),
 *   so it never takes clicks and never moves layout.
 * - Starts after load + idle, so it costs nothing before LCP; pixel ratio capped at 1.5.
 * - Particle count follows the viewport, the device (fewer on phones and low-power machines)
 *   and the page: sparsest and faintest on form pages (checkout, contact, cart), sparse on other
 *   content pages (no near-cream tones, alpha capped so text stays clean), richer on home,
 *   richest while the category ring is on screen (ambientBus).
 * - Paused while the tab is hidden, and while an opaque full-screen cover ([data-ambient-cover])
 *   fills the screen (no page uses one today; the hook is kept for a future opaque hero).
 * - Particles ease down to about a third of their alpha while they pass behind a heading,
 *   paragraph or list item, using text boxes cached in document coordinates (never measured per
 *   frame), so copy stays clean. Opaque cards and image boxes already sit above the layer.
 * - Petals drift away from the pointer and shift slightly with scroll (parallax by depth).
 * - Reduced motion: nothing is drawn at all.
 */
export function Ambient() {
  const ref = useRef<HTMLCanvasElement>(null);
  const pathname = usePathname() ?? "/";
  const pageLevel = levelForPath(pathname);
  const levelRef = useRef<AmbientLevel>(pageLevel);
  const pageLevelRef = useRef<AmbientLevel>(pageLevel);
  /** Hooks into the running layer, so a route change can re-fit it without a fake resize. */
  const api = useRef<{ setLevel(l: AmbientLevel): void; observeCover(): void; measure(): void } | null>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!ambientAllowed()) return;
    let idle = 0;
    let timer = 0;
    const start = () => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) idle = ric(() => setOn(true), { timeout: 2000 });
      else timer = window.setTimeout(() => setOn(true), 600);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idle && cic) cic(idle);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    let sprites = makeSprites(canvasDpr(window.devicePixelRatio));
    let target = 0;
    const parts: Particle[] = [];
    const rand = Math.random;
    const nav = navigator as Navigator & { deviceMemory?: number };
    const coarse = window.matchMedia("(pointer: coarse)").matches;

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const nd = canvasDpr(window.devicePixelRatio);
      if (nd !== dpr) sprites = makeSprites(nd);
      dpr = nd;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      retarget();
    };
    const retarget = () => {
      target = particleCount(levelRef.current, { width: w, height: h, cores: nav.hardwareConcurrency, memory: nav.deviceMemory, coarse });
      if (parts.length === 0) for (let i = 0; i < target; i++) parts.push(spawnParticle(rand, w, h, true, levelRef.current));
    };
    const setLevel = (l: AmbientLevel) => {
      levelRef.current = l;
      for (const p of parts) fitToLevel(p, l, rand);
      retarget();
    };

    let mx = -9999, my = -9999;
    const move = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
    };
    const out = () => {
      mx = my = -9999;
    };

    // An opaque full-screen cover ([data-ambient-cover], none today) hides this layer: no drawing while it fills the screen.
    let covered = 0;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) covered = e.isIntersecting ? e.intersectionRect.height / Math.max(1, window.innerHeight) : 0;
      },
      { threshold: [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1] },
    );
    const observeCover = () => {
      io.disconnect();
      covered = 0;
      document.querySelectorAll("[data-ambient-cover]").forEach((el) => io.observe(el));
    };
    observeCover();

    // Text blocks in document coordinates, re-measured on resize, route change and main resizing.
    let boxes: Box[] = [];
    const measure = () => {
      const sx = window.scrollX, sy0 = window.scrollY;
      const next: Box[] = [];
      document.querySelectorAll("main :is(h1,h2,h3,p,li)").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) next.push([r.left + sx, r.top + sy0, r.right + sx, r.bottom + sy0]);
      });
      boxes = next;
    };
    let measureTimer = 0;
    const measureSoon = () => {
      clearTimeout(measureTimer);
      measureTimer = window.setTimeout(measure, 120);
    };
    const ro = new ResizeObserver(measureSoon);
    const watchMain = () => {
      ro.disconnect();
      const main = document.querySelector("main");
      if (main) ro.observe(main);
      measureSoon();
    };
    watchMain();

    let raf = 0;
    let last = performance.now();
    let lastScroll = window.scrollY;
    let t = 0;
    let shown = false;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sy = window.scrollY;
      const ds = sy - lastScroll;
      lastScroll = sy;
      if (covered > 0.92) {
        if (shown) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          shown = false;
        }
        return;
      }
      shown = true;
      t += dt;
      // Grow or shrink towards the target count gently (one particle per frame at most).
      if (parts.length < target) parts.push(spawnParticle(rand, w, h, false, levelRef.current));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        const push = repel(p.x, p.y, mx, my);
        p.px = (p.px + push.dx * dt * 6) * 0.94;
        p.py = (p.py + push.dy * dt * 6) * 0.94;
        p.x += (p.vx + Math.cos(t * p.swayFreq * Math.PI * 2 + p.phase) * p.sway + p.px) * dt;
        p.y += (p.vy + p.py) * dt - ds * p.depth * 0.18;
        p.rot += p.spin * dt;
        const m = p.size * 2;
        if (p.y > h + m || p.y < -h * 0.6 || p.x < -m * 2 || p.x > w + m * 2) {
          if (parts.length > target) {
            parts.splice(i, 1);
            continue;
          }
          Object.assign(p, spawnParticle(rand, w, h, false, levelRef.current), { dim: p.dim });
          if (ds < 0) p.y = h + m * 0.5 - Math.random() * 20; // scrolling up: refill from below
          continue;
        }
        p.dim += (textDim(p.x, p.y, boxes, sy) - p.dim) * Math.min(1, dt * 6);
        const s = p.size / SPRITE;
        const flip = p.kind === "pollen" ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(t * p.flip * Math.PI * 2 + p.phase));
        const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
        const sx = s * flip * dpr, syy = s * dpr;
        ctx.setTransform(cos * sx, sin * sx, -sin * syy, cos * syy, p.x * dpr, p.y * dpr);
        ctx.globalAlpha = p.alpha * p.dim;
        ctx.drawImage(sprites[p.kind][p.tone], -SPRITE / 2, -SPRITE / 2, SPRITE, SPRITE);
      }
      ctx.globalAlpha = 1;
      if (canvas.dataset.n !== String(parts.length)) canvas.dataset.n = String(parts.length);
    };

    const visibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resize();
        measure();
      }, 150);
    };

    resize();
    const offLevel = onAmbientLevel((l) => setLevel(l ?? pageLevelRef.current));
    api.current = { setLevel, observeCover: () => { observeCover(); watchMain(); }, measure };

    raf = requestAnimationFrame(frame);
    canvas.dataset.on = "1";
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", out);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      io.disconnect();
      ro.disconnect();
      clearTimeout(measureTimer);
      api.current = null;
      offLevel();
      delete canvas.dataset.on;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", out);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [on]);

  // New route: new default level (unless a section overrides it) and a new hero/cover to watch.
  useEffect(() => {
    pageLevelRef.current = pageLevel;
    levelRef.current = getAmbientLevel() ?? pageLevel;
    if (!api.current) return;
    api.current.setLevel(levelRef.current);
    // The new page's DOM is committed by now; look for its cover after this frame.
    const id = requestAnimationFrame(() => api.current?.observeCover());
    return () => cancelAnimationFrame(id);
  }, [on, pathname, pageLevel]);

  return <canvas ref={ref} aria-hidden="true" className="mff-ambient" />;
}
