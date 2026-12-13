/** Hand-off from checkout to the thank-you page, in sessionStorage (this tab only, optional). */
export interface OrderHandoff {
  waUrl: string | null;
  /** Mobile: open WhatsApp once when the thank-you page appears. */
  auto: boolean;
}

const key = (id: string) => `mff-order:${id}`;

function store(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function saveHandoff(id: string, h: OrderHandoff): void {
  try {
    store()?.setItem(key(id), JSON.stringify(h));
  } catch {
    /* private mode: the page works without it */
  }
}

export function loadHandoff(id: string): OrderHandoff | null {
  try {
    const raw = store()?.getItem(key(id));
    if (!raw) return null;
    const h = JSON.parse(raw) as Partial<OrderHandoff>;
    if (typeof h.waUrl !== "string" || !h.waUrl.startsWith("https://wa.me/")) return h.waUrl === null ? { waUrl: null, auto: false } : null;
    return { waUrl: h.waUrl, auto: h.auto === true };
  } catch {
    return null;
  }
}

export function consumeAuto(id: string): void {
  const h = loadHandoff(id);
  if (h) saveHandoff(id, { ...h, auto: false });
}

/** Permanent server ids: MFF-YYYYMMDD-NNNN. Temporary offline ids carry a T and are never "received". */
export const isPermanentOrderId = (id: string) => /^MFF-\d{8}-\d{4,}$/.test(id);
