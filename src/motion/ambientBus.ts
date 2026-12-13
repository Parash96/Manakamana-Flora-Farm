import type { AmbientLevel } from "./ambientMath";

/**
 * Lets a section ask the site-wide background (Ambient.tsx) for more particles while it is on
 * screen — the category ring uses "rich". `null` hands control back to the page default.
 */
type Listener = (level: AmbientLevel | null) => void;

let override: AmbientLevel | null = null;
const listeners = new Set<Listener>();

export function setAmbientLevel(level: AmbientLevel | null): void {
  if (level === override) return;
  override = level;
  for (const l of listeners) l(level);
}

export function getAmbientLevel(): AmbientLevel | null {
  return override;
}

export function onAmbientLevel(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
