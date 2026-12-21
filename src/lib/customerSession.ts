import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { getStore } from "@/data/store";
import { cookieFromHeader } from "./auth";

export const CUSTOMER_COOKIE = "mff_customer";
/** Non-httpOnly, no personal data: lets the (static) header show "My account" without a request. */
export const ACCOUNT_HINT_COOKIE = "mff_acct";
export const CUSTOMER_MAX_AGE_S = 30 * 24 * 3600;
const AUDIENCE = "customer";
const KEY_PURPOSE = "mff-customer-session-v1";

export type SessionCustomer = { id: string; email: string; name: string; verified: boolean };

let cached: { secret: string; key: Uint8Array } | null = null;

/**
 * The customer cookie's signing key. A separate key from the admin's even when only SESSION_SECRET exists:
 * HMAC-SHA256(SESSION_SECRET, purpose). CUSTOMER_SESSION_SECRET (>= 32 chars) overrides it.
 */
export function customerKey(): Uint8Array | null {
  const own = process.env.CUSTOMER_SESSION_SECRET;
  const base = process.env.SESSION_SECRET;
  const secret = own && own.length >= 32 ? own : base && base.length >= 32 ? base : null;
  if (!secret) return null;
  if (cached?.secret !== secret) {
    cached = { secret, key: new Uint8Array(createHmac("sha256", secret).update(KEY_PURPOSE).digest()) };
  }
  return cached.key;
}

export const customerSessionsEnabled = () => customerKey() !== null;

/** Signed HS256 JWT, 30 days. Claims: typ, sub (customer id), sv. Never a role, never PII. */
export async function createCustomerSession(customerId: string, sv: number): Promise<string> {
  const key = customerKey();
  if (!key) throw new Error("SESSION_SECRET is not configured");
  return new SignJWT({ typ: "customer", sv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(customerId)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${CUSTOMER_MAX_AGE_S}s`)
    .sign(key);
}

/** Signature, audience and expiry only (no store read). */
export async function readCustomerSession(cookie: string | undefined | null): Promise<{ id: string; sv: number } | null> {
  const key = customerKey();
  if (!cookie || !key) return null;
  try {
    const { payload } = await jwtVerify(cookie, key, { algorithms: ["HS256"], audience: AUDIENCE });
    if (payload.typ !== "customer" || typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
    return { id: payload.sub, sv: payload.sv };
  } catch {
    return null;
  }
}

/**
 * The signed-in customer for a raw cookie value: reads the record, compares the session version and returns
 * FRESH name/email/verified from the store (never from the token). Any problem, store errors included: null.
 */
export async function customerFromCookie(cookie: string | undefined | null): Promise<SessionCustomer | null> {
  const s = await readCustomerSession(cookie);
  if (!s) return null;
  try {
    const c = await getStore().getCustomerById(s.id);
    if (!c || c.sv !== s.sv) return null;
    return { id: c.id, email: c.email, name: c.name, verified: c.verified };
  } catch {
    return null;
  }
}

/** For route handlers that hold the Request (no cookies() scope needed). */
export function customerFromRequest(req: Request): Promise<SessionCustomer | null> {
  return customerFromCookie(cookieFromHeader(req.headers.get("cookie"), CUSTOMER_COOKIE));
}

/** For server components, server actions and route handlers: the signed-in customer, or null. Makes the page dynamic. */
export async function getCustomer(): Promise<SessionCustomer | null> {
  try {
    return await customerFromCookie((await cookies()).get(CUSTOMER_COOKIE)?.value);
  } catch {
    return null;
  }
}

const base = () => ({ sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: CUSTOMER_MAX_AGE_S });

type Jar = { set: (name: string, value: string, opts?: Record<string, unknown>) => unknown; delete: (name: string) => unknown };

export async function startCustomerSession(jar: Jar, customerId: string, sv: number): Promise<void> {
  jar.set(CUSTOMER_COOKIE, await createCustomerSession(customerId, sv), { ...base(), httpOnly: true });
  jar.set(ACCOUNT_HINT_COOKIE, "1", { ...base(), httpOnly: false });
}

export function endCustomerSession(jar: Jar): void {
  jar.delete(CUSTOMER_COOKIE);
  jar.delete(ACCOUNT_HINT_COOKIE);
}

// ---- short-lived signed cookie for the Google flow (state, nonce, PKCE verifier, next, lang) ----
export const OAUTH_COOKIE = "mff_oauth";
export const OAUTH_PATH = "/api/auth/google";
export const OAUTH_MAX_AGE_S = 10 * 60;

export type OAuthState = { state: string; nonce: string; verifier: string; next: string; lang: "en" | "ne" };

export async function signOAuthState(s: OAuthState): Promise<string> {
  const key = customerKey();
  if (!key) throw new Error("SESSION_SECRET is not configured");
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("customer-oauth")
    .setExpirationTime(`${OAUTH_MAX_AGE_S}s`)
    .sign(key);
}

export async function readOAuthState(cookie: string | undefined | null): Promise<OAuthState | null> {
  const key = customerKey();
  if (!cookie || !key) return null;
  try {
    const { payload } = await jwtVerify(cookie, key, { algorithms: ["HS256"], audience: "customer-oauth" });
    const { state, nonce, verifier, next, lang } = payload as Partial<OAuthState>;
    if (!state || !nonce || !verifier || typeof next !== "string" || (lang !== "en" && lang !== "ne")) return null;
    return { state, nonce, verifier, next, lang };
  } catch {
    return null;
  }
}
