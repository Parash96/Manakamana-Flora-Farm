import "server-only";
import { getStore } from "@/data/store";

export const HOUR_MS = 3_600_000;
export const MIN_FILL_MS = 3000;

/**
 * Honeypot filled, or the form was filled faster than a human could. `elapsedMs` is computed
 * on the client's own clock (immune to clock skew); missing/non-numeric is NOT treated as a bot.
 */
export function looksLikeBot(body: { hp?: unknown; elapsedMs?: unknown }): boolean {
  if (typeof body.hp === "string" ? body.hp !== "" : body.hp != null) return true;
  return typeof body.elapsedMs === "number" && body.elapsedMs < MIN_FILL_MS;
}

/** true = allowed (and counted). */
export function allow(bucket: string, limit: number, now: Date): Promise<boolean> {
  return getStore().hit(bucket, limit, HOUR_MS, now);
}
