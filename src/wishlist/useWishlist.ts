"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** localStorage key and version, mirroring the cart's { v, ... } envelope. */
export const WISHLIST_KEY = "mff-wishlist";
const VERSION = 1;

export interface WishlistApi {
  ids: string[];
  toggle(id: string): void;
  has(id: string): boolean;
  count: number;
}

function load(): string[] {
  try {
    const raw = window.localStorage.getItem(WISHLIST_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as { v?: unknown; ids?: unknown };
    if (data?.v !== VERSION || !Array.isArray(data.ids)) return [];
    return [...new Set(data.ids.filter((x): x is string => typeof x === "string"))];
  } catch {
    return [];
  }
}

function save(ids: string[]): void {
  try {
    window.localStorage.setItem(WISHLIST_KEY, JSON.stringify({ v: VERSION, ids }));
  } catch {
    /* private mode or quota: ignore */
  }
}

const WishlistContext = createContext<WishlistApi | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    setIds(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === WISHLIST_KEY) setIds(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback((id: string) => {
    setIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      save(next);
      return next;
    });
  }, []);

  const api = useMemo<WishlistApi>(
    () => ({ ids, toggle, has: (id) => ids.includes(id), count: ids.length }),
    [ids, toggle],
  );
  return createElement(WishlistContext.Provider, { value: api }, children);
}

export function useWishlist(): WishlistApi {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used inside <WishlistProvider> (ShopProviders)");
  return ctx;
}
