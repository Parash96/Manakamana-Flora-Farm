import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { getStore } from "@/data/store";
import { loadEffectiveCreds, normalizeId } from "./adminCreds";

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

/** Configured = a session secret plus an admin account (stored, or the env bootstrap). */
export async function isAdminConfigured(): Promise<boolean> {
  if (!secretKey()) return false;
  try {
    return (await loadEffectiveCreds()) !== null;
  } catch {
    return false;
  }
}

/** Signed HS256 JWT valid for 7 days. `sv` is the session version it was issued under. */
export async function createSession(sv = 0): Promise<string> {
  const key = secretKey();
  if (!key) throw new Error("SESSION_SECRET is not configured");
  return new SignJWT({ role: "admin", sv })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_S}s`)
    .sign(key);
}

/**
 * Signature + expiry only (no store read, so the proxy can use it). A cookie without `sv` counts as 0.
 * Pages, server actions and the upload route must use `verifySession`, which also checks the version.
 */
export async function readSession(cookie: string | undefined | null): Promise<{ role: "admin"; sv: number } | null> {
  const key = secretKey();
  if (!cookie || !key) return null;
  try {
    const { payload } = await jwtVerify(cookie, key, { algorithms: ["HS256"] });
    if (payload.role !== "admin") return null;
    return { role: "admin", sv: typeof payload.sv === "number" ? payload.sv : 0 };
  } catch {
    return null;
  }
}

/** readSession plus the session-version check against the account (one store read). Fails closed. */
export async function verifySession(cookie: string | undefined | null): Promise<{ role: "admin"; sv: number } | null> {
  const session = await readSession(cookie);
  if (!session) return null;
  try {
    const eff = await loadEffectiveCreds();
    return eff && eff.creds.sv === session.sv ? session : null;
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

export const WRONG_LOGIN = "Wrong username or password";

/**
 * Checks username + password. Every attempt is counted against `login:<ip>` (5 per 15 min), so the 6th
 * attempt in the window is refused even with the correct credentials. The scrypt check always runs
 * (against the real hash) whatever the username, so a wrong username and a wrong password take the
 * same time and give the same error and status.
 */
export async function attemptLogin(username: string, password: string, ip: string, now = new Date()): Promise<LoginResult> {
  if (!secretKey()) return { ok: false, error: "Admin is not configured" };
  let eff;
  try {
    eff = await loadEffectiveCreds();
  } catch {
    console.error("auth: could not read the admin account");
    return { ok: false, error: "Sign-in is unavailable right now. Try again in a minute." };
  }
  if (!eff) return { ok: false, error: "Admin is not configured" };
  const allowed = await getStore().hit(`login:${ip}`, LOGIN_LIMIT, LOGIN_WINDOW_MS, now);
  if (!allowed) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
  const passwordOk = verifyPassword(password ?? "", eff.creds.passwordHash);
  const userOk = normalizeId(username ?? "") === normalizeId(eff.creds.username);
  if (!passwordOk || !userOk) return { ok: false, error: WRONG_LOGIN };
  return { ok: true, token: await createSession(eff.creds.sv) };
}
