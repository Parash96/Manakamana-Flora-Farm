"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Product } from "@/data/types";
import type { Lang } from "@/i18n/t";
import type { CatalogEntry } from "@/shop/catalog";
import { flyToCart } from "@/motion/flyToCart";
import { reducedMotion } from "@/motion/prefs";
import { cartStore, type CartLine } from "./cartStore";
import { reprice, type RepriceNotice } from "./reprice";
import { addOpensDrawer, DISMISSED_KEY, readFlag, writeFlag } from "./cartBar";

export type CartProduct = Pick<Product, "id" | "slug" | "options">;

export interface CartApi {
  lines: CartLine[];
  /**
   * Adds (or increases) a line at the option's current price. The drawer opens for adds until
   * the shopper has closed it once this session; after that the cart bar takes the adds.
   */
  add(product: CartProduct, optionKey: string, qty?: number, opts?: { from?: Element | null; openDrawer?: boolean }): void;
  setQty(productId: string, optionKey: string, qty: number): void;
  remove(productId: string, optionKey: string): void;
  /** Switches a line to another size at that size's current price (merging if it already exists). */
  setOption(productId: string, fromKey: string, toKey: string): void;
  /** Replaces the whole cart (used with the server's re-priced lines after a 409). */
  replaceLines(lines: CartLine[]): void;
  /** Empties the cart (only after the server saved the order). */
  clear(): void;
  count: number;
  subtotal: number;
  /** Changes found when the saved cart was re-checked against current prices and stock. */
  notices: RepriceNotice[];
  dismissNotices(): void;
  isOpen: boolean;
  open(): void;
  /** Closes the drawer (X, Escape, backdrop, a link inside): later adds go to the cart bar. */
  close(): void;
  /** The last add (for the cart bar's "+ Rose added"); `at` changes on every add. */
  lastAdded: { productId: string; at: number } | null;
  /** Compact product data by id (names, photos, options) for rendering lines. */
  catalog: Map<string, CatalogEntry>;
  lang: Lang;
  /** True once the saved cart has been read from localStorage (after hydration). */
  ready: boolean;
}

const CartContext = createContext<CartApi | null>(null);

const STORAGE_KEY = "mff-cart";

export function CartProvider({ catalog, lang, children }: { catalog: CatalogEntry[]; lang: Lang; children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [notices, setNotices] = useState<RepriceNotice[]>([]);
  const [isOpen, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [lastAdded, setLastAdded] = useState<CartApi["lastAdded"]>(null);
  const opener = useRef<HTMLElement | null>(null);
  const byId = useMemo(() => new Map(catalog.map((c) => [c.id, c])), [catalog]);

  const loadAndReprice = useCallback(() => {
    const saved = cartStore.load();
    if (catalog.length === 0) return { lines: saved, notices: [] as RepriceNotice[] };
    const r = reprice(saved, catalog);
    return { lines: r.lines, notices: r.notices };
  }, [catalog]);

  // Read the saved cart after hydration and re-check it against today's prices and stock.
  useEffect(() => {
    const r = loadAndReprice();
    setLines(r.lines);
    setNotices(r.notices);
    if (r.notices.length) cartStore.save(r.lines);
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setLines(loadAndReprice().lines);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [loadAndReprice]);

  const commit = useCallback((next: CartLine[]) => {
    setLines(next);
    cartStore.save(next);
  }, []);

  const open = useCallback(() => {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      opener.current ??= document.activeElement;
    }
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    writeFlag(DISMISSED_KEY, true);
    const el = opener.current;
    opener.current = null;
    if (!el || !el.isConnected) return;
    el.focus({ preventScroll: true });
    // The opener may be hidden until the drawer has closed (the cart bar): retry after the render.
    if (document.activeElement !== el) requestAnimationFrame(() => el.isConnected && el.focus({ preventScroll: true }));
  }, []);

  const add = useCallback<CartApi["add"]>(
    (product, optionKey, qty = 1, opts = {}) => {
      const option = product.options.find((o) => o.key === optionKey);
      if (!option || !option.inStock) return;
      setLines((prev) => {
        const next = cartStore.add(prev, { productId: product.id, slug: product.slug, optionKey, qty, unitPrice: option.price });
        cartStore.save(next);
        return next;
      });
      setLastAdded({ productId: product.id, at: Date.now() });
      if (!addOpensDrawer(readFlag(DISMISSED_KEY), opts.openDrawer)) {
        void flyToCart(opts.from);
        return;
      }
      if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        opener.current = document.activeElement;
      } else if (opts.from instanceof HTMLElement) opener.current = opts.from;
      if (reducedMotion() || !opts.from) {
        void flyToCart(opts.from);
        setOpen(true);
      } else {
        void flyToCart(opts.from).then(() => setOpen(true));
      }
    },
    [],
  );

  const api = useMemo<CartApi>(
    () => ({
      lines,
      add,
      setQty: (productId, optionKey, qty) => commit(cartStore.setQty(lines, productId, optionKey, qty)),
      remove: (productId, optionKey) => commit(cartStore.remove(lines, productId, optionKey)),
      setOption: (productId, fromKey, toKey) => {
        const from = lines.find((l) => l.productId === productId && l.optionKey === fromKey);
        const option = byId.get(productId)?.options.find((o) => o.key === toKey);
        if (!from || !option || !option.inStock || fromKey === toKey) return;
        const rest = cartStore.remove(lines, productId, fromKey);
        commit(cartStore.add(rest, { ...from, optionKey: toKey, unitPrice: option.price }));
      },
      replaceLines: (next) => commit(next),
      clear: () => commit([]),
      count: cartStore.count(lines),
      subtotal: lines.reduce((s, l) => s + l.unitPrice * l.qty, 0),
      notices,
      dismissNotices: () => setNotices([]),
      isOpen,
      open,
      close,
      lastAdded,
      catalog: byId,
      lang,
      ready,
    }),
    [lines, add, commit, notices, isOpen, open, close, lastAdded, byId, lang, ready],
  );

  return createElement(CartContext.Provider, { value: api }, children);
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider> (ShopProviders)");
  return ctx;
}
