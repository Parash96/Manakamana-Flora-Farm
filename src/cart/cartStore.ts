export type CartLine = {
  productId: string;
  slug: string;
  optionKey: string;
  qty: number;
  unitPrice: number;
};

const KEY = "mff-cart";
const MIN_QTY = 1;
const MAX_QTY = 99;

const clamp = (n: number) => Math.min(MAX_QTY, Math.max(MIN_QTY, Math.trunc(Number.isFinite(n) ? n : MIN_QTY)));
const same = (a: CartLine, productId: string, optionKey: string) =>
  a.productId === productId && a.optionKey === optionKey;

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isLine(x: unknown): x is CartLine {
  if (!x || typeof x !== "object") return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.productId === "string" &&
    typeof l.slug === "string" &&
    typeof l.optionKey === "string" &&
    typeof l.qty === "number" &&
    typeof l.unitPrice === "number"
  );
}

export const cartStore = {
  load(): CartLine[] {
    const s = storage();
    if (!s) return [];
    try {
      const raw = s.getItem(KEY);
      if (!raw) return [];
      const data = JSON.parse(raw) as { v?: unknown; lines?: unknown };
      if (!data || data.v !== 1 || !Array.isArray(data.lines)) return [];
      return data.lines.filter(isLine).map((l) => ({ ...l, qty: clamp(l.qty) }));
    } catch {
      return [];
    }
  },
  save(lines: CartLine[]): void {
    const s = storage();
    if (!s) return;
    try {
      s.setItem(KEY, JSON.stringify({ v: 1, lines }));
    } catch {
      /* quota or private mode: ignore */
    }
  },
  add(lines: CartLine[], line: CartLine): CartLine[] {
    const i = lines.findIndex((l) => same(l, line.productId, line.optionKey));
    if (i === -1) return [...lines, { ...line, qty: clamp(line.qty) }];
    return lines.map((l, j) => (j === i ? { ...l, unitPrice: line.unitPrice, qty: clamp(l.qty + line.qty) } : l));
  },
  setQty(lines: CartLine[], productId: string, optionKey: string, qty: number): CartLine[] {
    return lines.map((l) => (same(l, productId, optionKey) ? { ...l, qty: clamp(qty) } : l));
  },
  remove(lines: CartLine[], productId: string, optionKey: string): CartLine[] {
    return lines.filter((l) => !same(l, productId, optionKey));
  },
  count(lines: CartLine[]): number {
    return lines.reduce((n, l) => n + l.qty, 0);
  },
};
