"use client";

import { useEffect, useRef, useState } from "react";
import { PinIcon } from "@/components/icons";
import { mapSearchUrl } from "./mapUrls";

/** Google Maps embed URL for a free-text place query. */
export function mapEmbedUrl(query: string): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
}

/** How long the embed may take to fire `load` before we assume it is blocked and show a plain link. */
const MAP_TIMEOUT_MS = 6000;

/**
 * The map stays a static placeholder (no third-party requests, cookies or iframe cost) until it
 * comes within ~400px of the viewport, or the visitor asks for it.
 */
export function LazyMap({ query, title, loadLabel, openLabel }: { query: string; title: string; loadLabel: string; openLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState(false);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || load) return;
    if (typeof IntersectionObserver === "undefined") {
      setLoad(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLoad(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [load]);

  // Blocked third parties (Brave Shields, content blockers) leave the iframe empty: offer a link.
  useEffect(() => {
    if (!load || shown) return;
    const id = window.setTimeout(() => setFailed(true), MAP_TIMEOUT_MS);
    return () => window.clearTimeout(id);
  }, [load, shown]);

  return (
    <div ref={ref} data-lazy-map className="relative h-full min-h-[22rem] overflow-hidden rounded-[1.25rem] bg-[#16241b]">
      {/* Placeholder: a quiet contour pattern with a pin, shown until the iframe has loaded. */}
      <div aria-hidden={load && !failed} className={`absolute inset-0 grid place-items-center transition-opacity duration-700 ${shown ? "opacity-0" : "opacity-100"}`}>
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full text-cream/[0.07]" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 300">
          {Array.from({ length: 9 }, (_, i) => (
            <ellipse key={i} cx="210" cy="150" rx={30 + i * 26} ry={18 + i * 17} fill="none" stroke="currentColor" strokeWidth="1.2" transform={`rotate(${-12 + i * 3} 210 150)`} />
          ))}
        </svg>
        <div className="relative flex flex-col items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-terracotta text-base shadow-[0_0_0_10px_rgb(201_115_74/0.18)]">
            <PinIcon className="h-6 w-6" />
          </span>
          {!load ? (
            <button
              type="button"
              onClick={() => setLoad(true)}
              className="min-h-12 rounded-full border border-cream/25 px-6 text-cream transition-colors hover:border-leaf hover:text-leaf"
            >
              {loadLabel}
            </button>
          ) : failed && !shown ? (
            <a
              href={mapSearchUrl(query)}
              target="_blank"
              rel="noopener noreferrer"
              data-map-fallback
              className="inline-flex min-h-12 items-center rounded-full border border-cream/25 px-6 text-cream transition-colors hover:border-leaf hover:text-leaf"
            >
              {openLabel}
            </a>
          ) : null}
        </div>
      </div>
      {load ? (
        <iframe
          src={mapEmbedUrl(query)}
          title={title}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          onLoad={() => {
            setShown(true);
            setFailed(false);
          }}
          className={`absolute inset-0 h-full w-full border-0 ${failed && !shown ? "pointer-events-none" : ""} transition-opacity duration-700 [filter:invert(0.9)_hue-rotate(180deg)_saturate(0.6)_brightness(0.95)] ${shown ? "opacity-100" : "opacity-0"}`}
        />
      ) : null}
    </div>
  );
}
