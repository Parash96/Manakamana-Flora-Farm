"use client";

import { useEffect, useRef, useState } from "react";
import { finePointer, reducedMotion } from "./prefs";

const FIELDS = "input, textarea, select, [contenteditable='true'], [contenteditable='']";
const INTERACTIVE = "a, button, [role='button'], [role='option'], label, summary";

/**
 * Custom cursor for fine pointers (never on touch or under reduced motion): a cream dot that
 * follows exactly and a ring that lags behind. Over [data-cursor] the ring grows and shows the
 * attribute's label ("View", "Add"); over form fields it hides and the native caret returns.
 */
export function Cursor() {
  const [on, setOn] = useState(false);
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!finePointer() || reducedMotion()) return;
    setOn(true);
  }, []);

  useEffect(() => {
    if (!on) return;
    const html = document.documentElement;
    html.classList.add("mff-has-cursor");
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0, visible = false;

    const loop = () => {
      rx += (x - rx) * 0.16;
      ry += (y - ry) * 0.16;
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
      raf = requestAnimationFrame(loop);
    };
    const show = (v: boolean) => {
      if (v === visible) return;
      visible = v;
      html.dataset.cursorVisible = v ? "1" : "0";
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return show(false);
      x = e.clientX;
      y = e.clientY;
      if (!visible) {
        rx = x;
        ry = y;
      }
      if (dot.current) dot.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      show(true);
    };
    const over = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || !ring.current) return;
      const field = t.closest(FIELDS);
      const tagged = t.closest<HTMLElement>("[data-cursor]");
      const text = tagged?.dataset.cursor ?? "";
      ring.current.dataset.state = field ? "hidden" : text ? "label" : t.closest(INTERACTIVE) ? "hover" : "idle";
      if (dot.current) dot.current.dataset.state = field ? "hidden" : text ? "label" : "idle";
      if (label.current) label.current.textContent = text;
    };
    const leave = () => show(false);
    const down = () => ring.current?.classList.add("is-down");
    const up = () => ring.current?.classList.remove("is-down");

    raf = requestAnimationFrame(loop);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerover", over, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      cancelAnimationFrame(raf);
      html.classList.remove("mff-has-cursor");
      delete html.dataset.cursorVisible;
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerover", over);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, [on]);

  if (!on) return null;
  return (
    <div aria-hidden="true" className="mff-cursor">
      <div ref={ring} className="mff-cursor-ring" data-state="idle">
        <span ref={label} className="mff-cursor-label" />
      </div>
      <div ref={dot} className="mff-cursor-dot" data-state="idle" />
    </div>
  );
}
