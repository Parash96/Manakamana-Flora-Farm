"use client";

import { useEffect, useRef, useState } from "react";
import { afterLoadIdle } from "./afterLoadIdle";

/** 1x1 transparent GIF: a `<source>` that makes the browser skip the real poster on the other breakpoint. */
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

type Connection = { saveData?: boolean; effectiveType?: string };

/** Reduced motion, Save-Data, or (phones only) a 2g link: the poster is all this visitor gets. */
function posterOnly(phone: boolean): boolean {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  if (c?.saveData) return true;
  return phone && (c?.effectiveType === "2g" || c?.effectiveType === "slow-2g");
}

/**
 * The hero orchid: a poster (frame 0 of the same encode, server-rendered, LCP-safe) with a muted
 * looping turntable video over it. The video is added only after load + idle, only when this
 * island's wrapper is actually displayed (so the other breakpoint's island never downloads it),
 * fades in once it is `playing`, and is paused off-screen or in a hidden tab. Anything that goes
 * wrong (rejected play(), media error) leaves the poster. No mask here: the parent wrapper owns it.
 */
export function HeroOrchid({ size, className = "" }: { size: "1200" | "600"; className?: string }) {
  const phone = size === "600";
  const root = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const failedRef = useRef(false);
  const poster = `/hero/orchid-poster-${size}.webp`;

  useEffect(
    () =>
      afterLoadIdle(() => {
        if (posterOnly(phone)) return;
        if (!root.current || root.current.offsetParent === null) return; // display:none breakpoint
        setArmed(true);
      }),
    [phone],
  );

  useEffect(() => {
    const v = videoRef.current;
    if (!armed || !v) return;
    // React sets `muted` as a property only; iOS wants it before play().
    v.muted = v.defaultMuted = true;
    v.playsInline = true;
    const start = () => {
      try {
        void Promise.resolve(v.play()).catch(() => {
          failedRef.current = true;
          setFailed(true);
        });
      } catch {
        failedRef.current = true;
        setFailed(true);
      }
    };
    let onScreen = true;
    const sync = () => {
      if (onScreen && document.visibilityState !== "hidden") {
        if (v.paused && !failedRef.current) start();
      } else if (!v.paused) v.pause();
    };
    start();
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1]?.isIntersecting ?? onScreen;
      sync();
    });
    io.observe(v);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [armed]);

  return (
    <div ref={root} className={`relative h-full w-full ${className}`}>
      <picture className="block h-full w-full">
        <source media={phone ? "(min-width: 1280px)" : "(max-width: 1279px)"} srcSet={PIXEL} />
        <img
          src={poster}
          alt=""
          width={Number(size)}
          height={Number(size) * 1.25}
          fetchPriority="high"
          className="h-full w-full object-cover object-center"
        />
      </picture>
      {armed ? (
        <video
          ref={videoRef}
          data-failed={failed ? "" : undefined}
          muted
          loop
          playsInline
          autoPlay
          preload={phone ? "metadata" : "auto"}
          poster={poster}
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          onError={(e) => {
            // Source `error` events do not bubble in the DOM, but React may still route them here:
            // only a real failure of the video itself (not of a skipped source) gives up.
            if (e.target === e.currentTarget) setArmed(false);
          }}
          className="absolute inset-0 h-full w-full object-cover object-center"
          style={{ opacity: playing && !failed ? 1 : 0, transition: "opacity 0.4s ease-out" }}
        >
          <source src={`/hero/orchid-${size}.webm`} type='video/webm; codecs="vp9"' />
          <source src={`/hero/orchid-${size}.mp4`} type="video/mp4" onError={() => setArmed(false)} />
        </video>
      ) : null}
    </div>
  );
}
