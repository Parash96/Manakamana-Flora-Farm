"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ProductImage } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { getLenis } from "@/motion/lenisRef";
import { useFocusTrap } from "./useFocusTrap";
import { ChevronLeft, ChevronRight, CloseIcon } from "./icons";

/**
 * Full-screen photo viewer (modal). Tap/click the photo to toggle a 2x zoom you can pan by
 * scrolling; ← / → change photo, Escape closes.
 */
export function Zoom({
  images,
  index,
  onIndex,
  onClose,
  name,
  lang,
}: {
  images: ProductImage[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  name: string;
  lang: Lang;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  useFocusTrap(panel, true, onClose, closeBtn);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("mff-lock");
    getLenis()?.stop();
    return () => {
      root.classList.remove("mff-lock");
      getLenis()?.start();
    };
  }, []);

  const many = images.length > 1;
  const go = (d: number) => {
    setZoomed(false);
    onIndex((index + d + images.length) % images.length);
  };

  useEffect(() => {
    if (!many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Centre the scroll position when entering the zoomed state.
  useEffect(() => {
    const el = scroller.current;
    if (zoomed && el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
    }
  }, [zoomed]);

  const img = images[index];
  const nav = "absolute top-1/2 z-10 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-cream/15 text-cream backdrop-blur transition-colors hover:bg-cream/30";

  // Portalled to <body>: the gallery sits in a sticky column, which would trap the overlay's z-index.
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={t("gallery.zoom", lang)}
      className="fixed inset-0 z-[80] bg-base/95 backdrop-blur-sm"
    >
      <button
        ref={closeBtn}
        type="button"
        onClick={onClose}
        aria-label={t("gallery.close", lang)}
        className="absolute top-4 right-4 z-10 inline-flex h-12 w-12 items-center justify-center rounded-full bg-cream/15 text-cream backdrop-blur hover:bg-cream/30"
      >
        <CloseIcon width={24} height={24} />
      </button>
      {many ? (
        <>
          <button type="button" onClick={() => go(-1)} aria-label={t("gallery.prev", lang)} className={`${nav} left-3`}>
            <ChevronLeft width={24} height={24} />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t("gallery.next", lang)} className={`${nav} right-3`}>
            <ChevronRight width={24} height={24} />
          </button>
        </>
      ) : null}
      <div ref={scroller} data-lenis-prevent className="absolute inset-0 overflow-auto overscroll-contain">
        <div
          className="relative mx-auto transition-[width,height] duration-300"
          style={{ width: zoomed ? "220%" : "100%", height: zoomed ? "220%" : "100%", minWidth: "100%", minHeight: "100%" }}
        >
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={t("gallery.zoom", lang)}
            className={`absolute inset-0 ${zoomed ? "cursor-zoom-out" : "cursor-zoom-in"}`}
          >
            {img ? <Image key={img.url} src={img.url} alt={img.alt || name} fill sizes={zoomed ? "220vw" : "100vw"} className="object-contain p-4 sm:p-10" /> : null}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
