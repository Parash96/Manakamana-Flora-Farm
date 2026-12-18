import { plantInStock } from "@/data/stock";
import type { Product } from "@/data/types";
import { nepalDayNumber } from "@/lib/orderId";

/** Plants that can be Plant of the Day: in stock (some size buyable), with a photo, not supplies. */
export function plantOfDayPool<P extends Pick<Product, "id" | "category" | "inStock" | "options" | "images">>(products: P[]): P[] {
  return products
    .filter((p) => p.category !== "supplies" && plantInStock(p) && p.options.some((o) => o.inStock) && p.images.length > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** mulberry32: small, fast, deterministic. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Order of the pool for one cycle (a seeded shuffle of 0..n-1). */
function cycleOrder(n: number, cycle: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const rand = seeded(cycle * 2654435761 + 97);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function indexForDay(n: number, dayNumber: number): number {
  const cycle = Math.floor(dayNumber / n);
  const order = cycleOrder(n, cycle);
  const at = dayNumber - cycle * n;
  // First day of a cycle must not repeat the last day of the previous one: swap the first two.
  if (n > 1 && order[0] === cycleOrder(n, cycle - 1)[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order[at];
}

/**
 * Home "Plant of the Day". The owner's pinned plant (admin: "Pin as Plant of the Day"; stored as
 * plantOfTheMonth) wins. Otherwise a deterministic pick from the pool, keyed by the Nepal date:
 * the same all day, changing at Nepal midnight. Each cycle of n days shows every plant once in a
 * seeded order, so two days in a row never show the same plant (while there are two or more).
 */
export function pickPlantOfDay<P extends Pick<Product, "id" | "category" | "inStock" | "options" | "images" | "plantOfTheMonth">>(
  products: P[],
  now: Date,
): P | null {
  const pinned = products.find((p) => p.plantOfTheMonth);
  if (pinned) return pinned;
  const pool = plantOfDayPool(products);
  if (pool.length === 0) return null;
  return pool[indexForDay(pool.length, nepalDayNumber(now))] ?? null;
}
