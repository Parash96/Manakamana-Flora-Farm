import "server-only";
import { createHmac } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { Order } from "@/data/types";
import { isPermanentOrderId } from "./orderSession";

/** Signed list of the orders this browser placed: proof of "I placed this" without an account. */
export const PLACED_COOKIE = "mff_orders";
export const PLACED_MAX_AGE_S = 30 * 24 * 3600;
const AUDIENCE = "placed-orders";
const KEY_PURPOSE = "mff-placed-orders-v1";
const KEEP = 10;

let cached: { secret: string; key: Uint8Array } | null = null;

function placedKey(): Uint8Array | null {
  const base = process.env.SESSION_SECRET;
  if (!base || base.length < 32) return null;
  if (cached?.secret !== base) cached = { secret: base, key: new Uint8Array(createHmac("sha256", base).update(KEY_PURPOSE).digest()) };
  return cached.key;
}

/** Signed HS256 JWT. Without SESSION_SECRET the feature is off and this returns "". */
export async function signPlacedOrders(ids: string[]): Promise<string> {
  const key = placedKey();
  if (!key) return "";
  try {
    return await new SignJWT({ typ: "placed", ids: ids.slice(0, KEEP) })
      .setProtectedHeader({ alg: "HS256" })
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${PLACED_MAX_AGE_S}s`)
      .sign(key);
  } catch {
    return "";
  }
}

/** Bad, expired, unsigned or foreign cookie: []. Never throws. */
export async function readPlacedOrders(cookie: string | null | undefined): Promise<string[]> {
  const key = placedKey();
  if (!cookie || !key) return [];
  try {
    const { payload } = await jwtVerify(cookie, key, { algorithms: ["HS256"], audience: AUDIENCE });
    const ids = payload.ids;
    if (payload.typ !== "placed" || !Array.isArray(ids)) return [];
    return ids.filter((x): x is string => typeof x === "string" && isPermanentOrderId(x)).slice(0, KEEP);
  } catch {
    return [];
  }
}

/** New cookie value: `id` first, de-duplicated, the 10 newest kept. */
export async function withPlacedOrder(existing: string | undefined | null, id: string): Promise<string> {
  const prev = await readPlacedOrders(existing);
  return signPlacedOrders([id, ...prev.filter((x) => x !== id)]);
}

/** Set-Cookie header value (HttpOnly, SameSite=Lax, Secure in production). */
export function placedCookieHeader(value: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${PLACED_COOKIE}=${value}; Path=/; Max-Age=${PLACED_MAX_AGE_S}; HttpOnly; SameSite=Lax${secure}`;
}

/** This browser placed the order, or the signed-in customer owns it. */
export function canReportFor(order: Pick<Order, "id" | "customerId">, who: { placed: string[]; customerId?: string }): boolean {
  if (who.placed.includes(order.id)) return true;
  return !!who.customerId && order.customerId === who.customerId;
}
