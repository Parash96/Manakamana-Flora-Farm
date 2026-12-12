import "server-only";
import { getStore } from "@/data/store";

export const HOUR_MS = 3_600_000;
export const MIN_FILL_MS = 3000;

/** Honeypot filled, or form submitted faster than a human could. */
export function looksLikeBot(body: { hp?: unknown; startedAt?: unknown }, now: number): boolean {
  if (typeof body.hp === "string" ? body.hp !== "" : body.hp != null) return true;
  const started = Number(body.startedAt);
  return !Number.isFinite(started) || now - started < MIN_FILL_MS;
}

/** true = allowed (and counted). */
export function allow(bucket: string, limit: number, now: Date): Promise<boolean> {
  return getStore().hit(bucket, limit, HOUR_MS, now);
}
