"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { detectHeroCapabilities, heroMode } from "./capabilities";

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
 * `?still=1` (used by scripts/dev/hero-still.mjs) forces the frozen scene full-screen above
 * everything so the still can be captured from the very same renderer.
 */
export function HeroStage({ className = "" }: { className?: string }) {
  const [mode, setMode] = useState<"pending" | "static" | "3d" | "still">("pending");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("still")) {
      setMode("still");
      return;
    }
    return afterLoadIdle(() => setMode(heroMode(detectHeroCapabilities())));
  }, []);

  const still = mode === "still";
  const stage = (
    <div
      className={still ? "fixed inset-0 z-[300]" : className}
      data-hero-mode={mode}
      data-hero-ready={ready ? "1" : undefined}
      aria-hidden="true"
      style={still ? undefined : { opacity: ready ? 1 : 0, transition: "opacity 1.4s cubic-bezier(0.16, 1, 0.3, 1)" }}
    >
      {mode === "3d" || still ? (
        <SceneBoundary onError={() => setMode("static")}>
          <Scene still={still} onReady={() => setReady(true)} />
        </SceneBoundary>
      ) : null}
    </div>
  );
  // The capture frame escapes the hero's stacking context so nothing (header, preloader) covers it.
  return still ? createPortal(stage, document.body) : stage;
}
