"use client";

import { useEffect, useRef, useState } from "react";
import { flowerCursorAllowed } from "./prefs";

/** Native cursor here: form fields, and iframes (the map), whose pointer events never reach us. */
const FIELDS = "input, textarea, select, iframe, [contenteditable='true'], [contenteditable='']";
const INTERACTIVE = "a, button, [role='button'], [role='option'], label, summary";
const TRAIL = 10;

/** Five-petal blossom: coral-pink petals, a yellow centre. Drawn round (0,0) = the hotspot. */
function Blossom() {
  return (
    <svg viewBox="-24 -24 48 48" width="48" height="48" className="mff-flower-svg" aria-hidden="true">
      <defs>
        <radialGradient id="mff-petal-g" cx="0" cy="0" r="20" gradientUnits="userSpaceOnUse">
          <stop offset="0.15" stopColor="#fbe3e6" />
          <stop offset="0.55" stopColor="#f4a3b5" />
          <stop offset="1" stopColor="#ee8a73" />
        </radialGradient>
      </defs>
      {[0, 72, 144, 216, 288].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path
            className="mff-petal"
            d="M0 -3 C 7 -6, 8.5 -15, 2.6 -19 Q 0 -17, -2.6 -19 C -8.5 -15, -7 -6, 0 -3 Z"
            fill="url(#mff-petal-g)"
            stroke="#0f1a14"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
        </g>
      ))}
      <circle r="4.6" fill="#f5c94a" stroke="#c98a2a" strokeWidth="0.9" />
      <circle r="1.3" fill="#c98a2a" />
    </svg>
  );
}

/**
 * Flower cursor for mouse and trackpad (never on touch, never under reduced motion; admin pages
 * never mount it). The blossom's centre sits exactly on the pointer, so clicks land where they
 * look. It turns gently with the pointer's movement, opens its petals and grows over links and
 * buttons, squishes on press, and sheds a few petals that fade as it moves. Over [data-cursor]
 * it shows the attribute's label ("View", "Add"); over form fields it hides and the native caret
 * returns.
 */
export function Cursor() {
  const [on, setOn] = useState(false);
  const flower = useRef<HTMLDivElement>(null);
  const spin = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const trail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (flowerCursorAllowed()) setOn(true);
  }, []);

  useEffect(() => {
    if (!on) return;
    const html = document.documentElement;
    html.classList.add("mff-has-cursor");
    let x = -100, y = -100, px = -100;
    let rot = 0, rotTarget = 0, raf = 0, visible = false, dirty = true;
    let lastDrop = { x: -999, y: -999, t: 0 };
    let trailIndex = 0;
    let state = "idle";

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      if (dirty && flower.current) {
        flower.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        dirty = false;
      }
      // Turn with horizontal movement, plus a slow idle drift; eased so it never jitters.
      rotTarget += (x - px) * 0.9 + 0.12;
      px = x;
      rot += (rotTarget - rot) * 0.12;
      if (spin.current) spin.current.style.transform = `rotate(${rot.toFixed(2)}deg)`;
      // Shed a petal every ~56px of travel (not more than ~12 a second), only when idle-sized.
      const dist = Math.hypot(x - lastDrop.x, y - lastDrop.y);
      if (state === "idle" && dist > 56 && now - lastDrop.t > 80 && trail.current) {
        const el = trail.current.children[trailIndex % TRAIL] as HTMLElement | undefined;
        trailIndex++;
        if (el) {
          el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${Math.round(Math.random() * 360)}deg)`;
          el.classList.remove("is-on");
          void el.offsetWidth; // restart the fade animation on this one element
          el.classList.add("is-on");
        }
        lastDrop = { x, y, t: now };
      }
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
        px = x;
        lastDrop = { x, y, t: 0 };
      }
      dirty = true;
      show(true);
    };
    const setState = (s: string) => {
      state = s;
      if (flower.current) flower.current.dataset.state = s;
    };
    const over = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t) return;
      const field = t.closest(FIELDS);
      const tagged = t.closest<HTMLElement>("[data-cursor]");
      const text = tagged?.dataset.cursor ?? "";
      setState(field ? "hidden" : text ? "label" : t.closest(INTERACTIVE) ? "hover" : "idle");
      if (label.current) label.current.textContent = text;
    };
    const leave = () => show(false);
    const down = () => flower.current?.classList.add("is-down");
    const up = () => flower.current?.classList.remove("is-down");

    raf = requestAnimationFrame(loop);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerover", over, { passive: true });
    html.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      cancelAnimationFrame(raf);
      html.classList.remove("mff-has-cursor");
      delete html.dataset.cursorVisible;
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerover", over);
      html.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, [on]);

  if (!on) return null;
  return (
    <div aria-hidden="true" className="mff-cursor">
      <div ref={trail}>
        {Array.from({ length: TRAIL }, (_, i) => (
          <i key={i} className="mff-trail" />
        ))}
      </div>
      <div ref={flower} className="mff-flower" data-state="idle">
        <div className="mff-flower-scale">
          <div ref={spin} className="mff-flower-spin">
            <Blossom />
          </div>
        </div>
        <span ref={label} className="mff-cursor-label" />
      </div>
    </div>
  );
}
