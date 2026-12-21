"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CartLine } from "@/cart/cartStore";
import type { Vehicle } from "@/data/types";

export interface Pin { lat: number; lng: number }
/** What /api/delivery/quote answers (and what a 409 from /api/orders carries). */
export interface ShownQuote { fee: number; vehicle: Vehicle; reason: string; distanceKm: number }

export type QuoteStatus = "idle" | "loading" | "ok" | "outside" | "failed" | "too-many";

const DEBOUNCE_MS = 400;

/**
 * Pin + live delivery quote for the checkout. The pin changes only when the map stops moving (moveend), and
 * the request is debounced again here, so a customer never causes a request per drag frame. Server-only routing:
 * the browser only ever talks to our own /api/delivery/quote.
 */
export function useDeliveryQuote(lines: CartLine[]) {
  const [pin, setPin] = useState<Pin | null>(null);
  const [status, setStatus] = useState<QuoteStatus>("idle");
  const [quote, setQuote] = useState<ShownQuote | null>(null);
  const [needPin, setNeedPin] = useState(false);
  const [changed, setChanged] = useState(false);
  const [limited, setLimited] = useState(false);
  const last = useRef<ShownQuote | null>(null);
  const adopted = useRef<{ lat: number; lng: number } | null>(null);

  const itemsKey = useMemo(() => lines.map((l) => `${l.productId}:${l.optionKey}:${l.qty}`).join("|"), [lines]);

  useEffect(() => {
    if (!pin) return;
    const a = adopted.current;
    // A 409 already told us the fresh quote for this exact pin: don't ask again.
    if (a && a.lat === pin.lat && a.lng === pin.lng) {
      adopted.current = null;
      return;
    }
    const items = itemsKey ? itemsKey.split("|").map((s) => { const [productId, optionKey, qty] = s.split(":"); return { productId, optionKey, qty: Number(qty) }; }) : [];
    if (items.length === 0) return;
    setStatus("loading");
    setQuote(null);
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/delivery/quote", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lat: pin.lat, lng: pin.lng, items }),
          signal: ctl.signal,
        });
        if (res.status === 200) {
          const j = (await res.json()) as ShownQuote;
          const q = { fee: j.fee, vehicle: j.vehicle, reason: j.reason, distanceKm: j.distanceKm };
          last.current = q;
          setQuote(q);
          setLimited(false);
          setStatus("ok");
        } else if (res.status === 422) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          setStatus(j.error === "outside" ? "outside" : "failed");
        } else if (res.status === 429 && last.current) {
          // Keep the last quote on screen (the server re-checks the fee on order); never a blank charge.
          setQuote(last.current);
          setLimited(true);
          setStatus("ok");
        } else setStatus(res.status === 429 ? "too-many" : "failed");
      } catch (e) {
        if ((e as { name?: string }).name !== "AbortError") setStatus("failed");
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [pin, itemsKey]);

  const choose = useCallback((p: Pin) => {
    setNeedPin(false);
    setChanged(false);
    setPin((old) => (old && old.lat === p.lat && old.lng === p.lng ? old : p));
  }, []);

  return {
    pin,
    status,
    quote: status === "ok" ? quote : null,
    needPin,
    limited,
    changed,
    choose,
    /** Submit was tried before there was a usable quote. */
    require: () => setNeedPin(true),
    /** The server (order or quote) says this pin is outside Pokhara. */
    serverOutside: () => setStatus("outside"),
    /** A 409 from the order: show the server's fresh number and ask the customer to confirm again. */
    adopt: (q: ShownQuote) => {
      adopted.current = pin ? { lat: pin.lat, lng: pin.lng } : null;
      setQuote(q);
      setStatus("ok");
      setChanged(true);
    },
  };
}

export type DeliveryQuoteState = ReturnType<typeof useDeliveryQuote>;
