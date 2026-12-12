// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { attemptLogin, createSession, hashPassword, readSession, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { proxy } from "@/proxy";
import { setupStore } from "./api.helpers";

const SECRET = "x".repeat(40);
let ctx: Awaited<ReturnType<typeof setupStore>>;

beforeEach(async () => {
  ctx = await setupStore();
  process.env.SESSION_SECRET = SECRET;
  process.env.ADMIN_PASSWORD_HASH = hashPassword("correct horse");
});
afterEach(async () => {
  delete process.env.SESSION_SECRET;
  delete process.env.ADMIN_PASSWORD_HASH;
  await ctx.cleanup();
});

describe("password hashing", () => {
  it("verifies the right password and rejects others / malformed hashes", () => {
    const h = hashPassword("pw1");
    expect(h).toMatch(/^scrypt\$[^$]+\$[^$]+$/);
    expect(verifyPassword("pw1", h)).toBe(true);
    expect(verifyPassword("pw2", h)).toBe(false);
    expect(verifyPassword("pw1", "garbage")).toBe(false);
    expect(hashPassword("pw1")).not.toBe(h); // salted
  });
});

describe("sessions", () => {
  it("round-trips a valid cookie", async () => {
    expect(await readSession(await createSession())).toEqual({ role: "admin" });
  });
  it("rejects tampered, expired, wrong-secret and missing cookies", async () => {
    const good = await createSession();
    expect(await readSession(good.slice(0, -2) + "xx")).toBeNull();
    expect(await readSession(undefined)).toBeNull();
    expect(await readSession("nonsense")).toBeNull();
    const key = new TextEncoder().encode(SECRET);
    const expired = await new SignJWT({ role: "admin" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 1000)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(key);
    expect(await readSession(expired)).toBeNull();
    const other = await new SignJWT({ role: "admin" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("y".repeat(40)));
    expect(await readSession(other)).toBeNull();
  });
  it("short SESSION_SECRET means no session at all", async () => {
    const good = await createSession();
    process.env.SESSION_SECRET = "short";
    expect(await readSession(good)).toBeNull();
  });
});

describe("login", () => {
  const now = new Date("2026-12-13T10:00:00Z");
  it("accepts the right password and rejects a wrong one", async () => {
    expect((await attemptLogin("nope", "1.1.1.1", now)).ok).toBe(false);
    const r = await attemptLogin("correct horse", "1.1.1.1", now);
    expect(r.ok).toBe(true);
  });
  it("locks the 6th attempt in 15 minutes even with the right password", async () => {
    for (let i = 0; i < 5; i++) expect(await attemptLogin("wrong", "2.2.2.2", now)).toMatchObject({ ok: false, error: "Wrong password" });
    const r = await attemptLogin("correct horse", "2.2.2.2", now);
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toMatch(/Too many/);
    // other IP unaffected; and the window expires
    expect((await attemptLogin("correct horse", "3.3.3.3", now)).ok).toBe(true);
    expect((await attemptLogin("correct horse", "2.2.2.2", new Date(now.getTime() + 16 * 60_000))).ok).toBe(true);
  });
  it("is never possible when not configured", async () => {
    delete process.env.ADMIN_PASSWORD_HASH;
    expect(await attemptLogin("", "1.1.1.1", now)).toEqual({ ok: false, error: "Admin is not configured" });
    process.env.ADMIN_PASSWORD_HASH = hashPassword("a");
    delete process.env.SESSION_SECRET;
    expect(await attemptLogin("a", "1.1.1.1", now)).toEqual({ ok: false, error: "Admin is not configured" });
  });
});

describe("proxy gate", () => {
  const req = (path: string, cookie?: string) =>
    new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} });
  it("redirects /admin paths without a valid cookie to /admin/login", async () => {
    for (const bad of [undefined, "tampered"]) {
      const res = await proxy(req("/admin/orders", bad));
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/admin/login");
    }
    expect((await proxy(req("/admin"))).status).toBe(307);
  });
  it("lets the login page and valid sessions through", async () => {
    expect((await proxy(req("/admin/login"))).headers.get("location")).toBeNull();
    const res = await proxy(req("/admin/orders", await createSession()));
    expect(res.headers.get("location")).toBeNull();
  });
});
