"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { captureRequested, detectHeroCapabilities, heroMode } from "./capabilities";

// The three.js chunk is fetched only when the gate below says '3d'.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

/** A failing WebGL context (lost, blocked, driver bug) leaves the still in place, never a broken page. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Runs `fn` once the page has loaded and the main thread is idle, so the scene never competes with first paint. */
function afterLoadIdle(fn: () => void): () => void {
  let cancelled = false;
  let idle = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    if (cancelled) return;
    if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(() => !cancelled && fn(), { timeout: 2500 });
    else timer = setTimeout(() => !cancelled && fn(), 200);
  };
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", run);
    if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
    if (timer) clearTimeout(timer);
  };
}

/**
 * Client island of the hero. Starts as nothing (the server-rendered still shows through); after
 * load + idle it checks the device and, only when heroMode() is '3d', mounts the lazy scene and
 * fades it in over the still once its first frames are drawn.
 *
 * `?still=1` forces the frozen scene full-screen above everything so scripts/dev/hero-still.mjs
 * can capture the still from the very same renderer — only in a build made with
 * NEXT_PUBLIC_HERO_CAPTURE=1 (inlined at build time); production ignores it.
 */
export function HeroStage({ className = "" }: { className?: string }) {
  const [mode, setMode] = useState<"pending" | "static" | "3d" | "3d-box" | "still">("pending");
  const [ready, setReady] = useState(false);
  const [framing, setFraming] = useState<"default" | "box">("default");

  useEffect(() => {
    if (captureRequested(window.location.search, process.env.NEXT_PUBLIC_HERO_CAPTURE)) {
      // `?still=box` frames the plant for the phone box (4:5); plain `?still=1` is the full-bleed scene.
      setFraming(new URLSearchParams(window.location.search).get("still") === "box" ? "box" : "default");
      setMode("still");
      return;
    }
    return afterLoadIdle(() => setMode(heroMode(detectHeroCapabilities())));
  }, []);

  const [box, setBox] = useState<Element | null>(null);

  // "3d-box": the stage lives inside the phone row box, found once when the mode is decided.
  // No box in the page: stay on the still. The mode is never re-decided on resize or rotation;
  // the box is md:hidden, so a rotated phone hides it and the Driver stops drawing offscreen.
  useEffect(() => {
    if (mode !== "3d-box") return;
    const el = document.querySelector("[data-hero-box]");
    if (el) setBox(el);
    else setMode("static");
  }, [mode]);

  const still = mode === "still";
  const live = mode === "3d" || mode === "3d-box";
  const stage = (
    <div
      className={still ? "fixed inset-0 z-[300]" : mode === "3d-box" ? "absolute inset-0" : className}
      data-hero-mode={mode}
      data-hero-ready={ready ? "1" : undefined}
      aria-hidden="true"
      style={still ? undefined : { opacity: ready ? 1 : 0, transition: "opacity 1.4s cubic-bezier(0.16, 1, 0.3, 1)" }}
    >
      {(live && (mode === "3d" || box)) || still ? (
        <SceneBoundary onError={() => setMode("static")}>
          <Scene
            still={still}
            framing={mode === "3d-box" ? "box" : framing}
            parallax={mode !== "3d-box"}
            onReady={() => setReady(true)}
            onContextLost={() => setMode("static")}
            onFallback={() => setMode("static")}
          />
        </SceneBoundary>
      ) : null}
    </div>
  );
  // The capture frame escapes the hero's stacking context so nothing (header, preloader) covers it.
  if (still) return createPortal(stage, document.body);
  if (mode === "3d-box") return box ? createPortal(stage, box) : null;
  return stage;
}
