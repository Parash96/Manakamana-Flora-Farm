"use client";

// Map tiles and data: (c) OpenStreetMap contributors, ODbL. Attribution is shown on the map.
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import type { Pin } from "./useDeliveryQuote";

/** Pokhara city centre (Chipledhunga). */
const POKHARA: [number, number] = [28.2096, 83.9856];
const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

/**
 * The customer moves the MAP under a fixed centre pin (a draggable marker fights page scroll on phones).
 * The pin is reported on moveend only, and not at all until the customer (or "Use my location") moves it.
 * Arrow keys pan when the map has focus. Loaded client-side only, from DeliveryPicker.
 */
export default function DeliveryMap({ pin, onPick, label }: { pin: Pin | null; onPick: (p: Pin) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const map = L.map(el, {
      center: pin ? [pin.lat, pin.lng] : POKHARA,
      zoom: pin ? 16 : 13,
      scrollWheelZoom: false, // the page must still scroll with a mouse over the map
      keyboard: true,
      attributionControl: true,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    let ready = false;
    const t = setTimeout(() => {
      map.invalidateSize();
      ready = true;
    }, 0);
    map.on("moveend", () => {
      if (!ready) return;
      const c = map.getCenter();
      pick.current({ lat: round5(c.lat), lng: round5(c.lng) });
    });
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    mapRef.current = map;
    return () => {
      clearTimeout(t);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later pin changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Use my location" sets the pin from outside: bring the map to it.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pin) return;
    const c = map.getCenter();
    if (round5(c.lat) !== pin.lat || round5(c.lng) !== pin.lng) map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), 16));
  }, [pin]);

  // isolate: Leaflet panes use z-index 400–1000; keep them inside the map so the site cursor (z-110) stays visible above it.
  return (
    <div className="relative isolate overflow-hidden rounded-xl border border-cream/25">
      <div ref={box} role="application" aria-label={label} className="h-[280px] w-full bg-cream/10 md:h-[340px]" />
      {/* Fixed centre pin: its tip is the map centre. */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full">
        <svg width="32" height="42" viewBox="0 0 32 42" className="drop-shadow-md">
          <path d="M16 41C16 41 3 26 3 15a13 13 0 0 1 26 0c0 11-13 26-13 26Z" fill="#c8693f" stroke="#fff" strokeWidth="2" />
          <circle cx="16" cy="15" r="5" fill="#fff" />
        </svg>
      </div>
    </div>
  );
}
