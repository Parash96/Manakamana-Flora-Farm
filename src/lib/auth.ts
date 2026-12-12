import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { getStore } from "@/data/store";

export const SESSION_COOKIE = "mff_admin";
export const SESSION_MAX_AGE_S = 7 * 24 * 3600;
export const LOGIN_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const KEYLEN = 64;

/** `scrypt$<saltB64>$<hashB64>` */
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, KEYLEN);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

/** Constant-time compare against a stored `scrypt$salt$hash`. Malformed hash -> false. */
export function verifyPassword(pw: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  if (expected.length === 0) return false;
  const actual = scryptSync(pw, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

function secretKey(): Uint8Array | null {
  const s = process.env.SESSION_SECRET;
  return s && s.length >= 32 ? new TextEncoder().encode(s) : null;
}

export function isAdminConfigured(): boolean {
  return !!process.env.ADMIN_PASSWORD_HASH && !!secretKey();
}

/** Signed HS256 JWT valid for 7 days. */
export async function createSession(): Promise<string> {
  const key = secretKey();
  if (!key) throw new Error("SESSION_SECRET is not configured");
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_S}s`)
    .sign(key);
}

/** Returns the payload for a valid, unexpired cookie value; otherwise null. */
export async function readSession(cookie: string | undefined | null): Promise<{ role: "admin" } | null> {
  const key = secretKey();
  if (!cookie || !key) return null;
  try {
    const { payload } = await jwtVerify(cookie, key, { algorithms: ["HS256"] });
    return payload.role === "admin" ? { role: "admin" } : null;
  } catch {
    return null;
  }
}

export function cookieFromHeader(header: string | null | undefined, name = SESSION_COOKIE): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export type LoginResult = { ok: true; token: string } | { ok: false; error: string };

/**
 * Checks the password. Every attempt is counted against `login:<ip>` (5 per 15 min), so the 6th
 * attempt in the window is refused even with the correct password.
 */
export async function attemptLogin(password: string, ip: string, now = new Date()): Promise<LoginResult> {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash || !secretKey()) return { ok: false, error: "Admin is not configured" };
  const allowed = await getStore().hit(`login:${ip}`, LOGIN_LIMIT, LOGIN_WINDOW_MS, now);
  if (!allowed) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
  if (!password || !verifyPassword(password, hash)) return { ok: false, error: "Wrong password" };
  return { ok: true, token: await createSession() };
}
