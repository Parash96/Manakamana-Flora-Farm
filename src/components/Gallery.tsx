"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ProductImage } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { Zoom } from "./Zoom";
import { LeafPlaceholder, ZoomIcon } from "./icons";

/**
 * Product photo gallery: big photo, thumbnails (when there is more than one), ← / → to change
 * photo, hover-to-zoom with a mouse and a full-screen zoom (click/tap) for everyone.
 */
export function Gallery({ images, name, lang, blur }: { images: ProductImage[]; name: string; lang: Lang; blur?: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const many = images.length > 1;
  const img = images[index];

  const onKey = (e: KeyboardEvent) => {
    if (!many || open) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setIndex((i) => (i + 1) % images.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setIndex((i) => (i - 1 + images.length) % images.length);
    }
  };

  // Mouse only: touch and pen use the tap-to-open full-screen zoom instead.
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    setHover({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label={t("gallery.label", lang, { name })}
      tabIndex={many ? 0 : undefined}
      onKeyDown={onKey}
      className="flex flex-col gap-3 rounded-[1.5rem] outline-none focus-visible:ring-2 focus-visible:ring-leaf focus-visible:ring-offset-4 focus-visible:ring-offset-base"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-[#e7e2d3]">
        {img ? (
          <button
            ref={opener}
            type="button"
            onClick={() => setOpen(true)}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            aria-label={t("gallery.zoom", lang)}
            className="absolute inset-0 cursor-zoom-in"
          >
            <Image
              key={img.url}
              src={img.url}
              alt={img.alt || name}
              fill
              priority
              sizes="(min-width: 1024px) 46vw, 100vw"
              placeholder={blur && index === 0 ? "blur" : "empty"}
              blurDataURL={blur}
              className="object-cover transition-transform duration-200 ease-out"
              style={hover ? { transform: "scale(2)", transformOrigin: `${hover.x}% ${hover.y}%` } : undefined}
            />
          </button>
        ) : (
          <LeafPlaceholder className="absolute inset-0 m-auto h-24 w-24 text-base/20" />
        )}
        {img ? (
          <span aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-cream/90 text-base shadow-sm">
            <ZoomIcon width={20} height={20} />
          </span>
        ) : null}
      </div>

      {many ? (
        <ul className="flex gap-2.5 overflow-x-auto pb-1">
          {images.map((im, i) => (
            <li key={im.url} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t("gallery.photo", lang, { n: i + 1, total: images.length })}
                aria-current={i === index ? "true" : undefined}
                className={`relative block h-16 w-16 overflow-hidden rounded-xl bg-[#e7e2d3] transition-[box-shadow,opacity] duration-200 sm:h-20 sm:w-20 ${
                  i === index ? "opacity-100 ring-2 ring-leaf ring-offset-2 ring-offset-base" : "opacity-70 hover:opacity-100"
                }`}
              >
                <Image src={im.url} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {open ? (
        <Zoom
          images={images}
          index={index}
          onIndex={setIndex}
          name={name}
          lang={lang}
          onClose={() => {
            setOpen(false);
            requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
          }}
        />
      ) : null}
    </div>
  );
}
