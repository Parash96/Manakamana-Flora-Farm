// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { attemptLogin, createSession, hashPassword, isAdminConfigured, readSession, SESSION_COOKIE, verifyPassword, verifySession, WRONG_LOGIN } from "@/lib/auth";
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
    expect(await readSession(await createSession())).toEqual({ role: "admin", sv: 0 });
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
  it("accepts the right username and password", async () => {
    expect((await attemptLogin("admin", "correct horse", "1.1.1.1", now)).ok).toBe(true);
    expect((await attemptLogin("  Admin ", "correct horse", "1.1.1.1", now)).ok).toBe(true); // case/space-insensitive name
  });
  it("wrong username and wrong password give the identical error", async () => {
    const wrongUser = await attemptLogin("nobody", "correct horse", "1.1.1.1", now);
    const wrongPw = await attemptLogin("admin", "nope", "1.1.1.1", now);
    const both = await attemptLogin("nobody", "nope", "1.1.1.1", now);
    expect(wrongUser).toEqual({ ok: false, error: WRONG_LOGIN });
    expect(wrongPw).toEqual(wrongUser);
    expect(both).toEqual(wrongUser);
  });
  it("locks the 6th attempt in 15 minutes even with the right credentials", async () => {
    for (let i = 0; i < 5; i++) expect(await attemptLogin("admin", "wrong", "2.2.2.2", now)).toMatchObject({ ok: false, error: WRONG_LOGIN });
    const r = await attemptLogin("admin", "correct horse", "2.2.2.2", now);
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toMatch(/Too many/);
    expect((await attemptLogin("admin", "correct horse", "3.3.3.3", now)).ok).toBe(true);
    expect((await attemptLogin("admin", "correct horse", "2.2.2.2", new Date(now.getTime() + 16 * 60_000))).ok).toBe(true);
  });
  it("is never possible when not configured", async () => {
    delete process.env.ADMIN_PASSWORD_HASH;
    expect(await attemptLogin("admin", "", "1.1.1.1", now)).toEqual({ ok: false, error: "Admin is not configured" });
    expect(await isAdminConfigured()).toBe(false);
    process.env.ADMIN_PASSWORD_HASH = hashPassword("a");
    expect(await isAdminConfigured()).toBe(true);
    delete process.env.SESSION_SECRET;
    expect(await attemptLogin("admin", "a", "1.1.1.1", now)).toEqual({ ok: false, error: "Admin is not configured" });
  });
  it("env fallback: ADMIN_USERNAME overrides the default 'admin'", async () => {
    process.env.ADMIN_USERNAME = "parash";
    try {
      expect((await attemptLogin("admin", "correct horse", "1.1.1.1", now)).ok).toBe(false);
      expect((await attemptLogin("parash", "correct horse", "1.1.1.1", now)).ok).toBe(true);
    } finally {
      delete process.env.ADMIN_USERNAME;
    }
  });
  it("once the store has a record, env credentials are ignored entirely", async () => {
    await ctx.store.saveAdminCredentials({ username: "owner", email: "o@x.np", passwordHash: hashPassword("brand new password"), sv: 0 });
    expect((await attemptLogin("admin", "correct horse", "1.1.1.1", now)).ok).toBe(false);
    expect((await attemptLogin("owner", "correct horse", "1.1.1.1", now)).ok).toBe(false);
    expect((await attemptLogin("owner", "brand new password", "1.1.1.1", now)).ok).toBe(true);
  });
  it("fails closed (no env fallback) when the store errors", async () => {
    ctx.store.getAdminCredentials = async () => {
      throw new Error("db down");
    };
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await attemptLogin("admin", "correct horse", "1.1.1.1", now)).ok).toBe(false);
    expect(await verifySession(await createSession(0))).toBeNull();
    expect(await isAdminConfigured()).toBe(false);
    err.mockRestore();
  });
});

describe("session version", () => {
  it("a cookie is valid only while its sv matches the account's", async () => {
    const old = await createSession(0);
    expect(await verifySession(old)).not.toBeNull();
    const creds = { username: "admin", email: "", passwordHash: hashPassword("x"), sv: 1 };
    await ctx.store.saveAdminCredentials(creds);
    expect(await verifySession(old)).toBeNull(); // bumped: old cookie dead
    expect(await verifySession(await createSession(1))).not.toBeNull();
    expect(await readSession(old)).not.toBeNull(); // signature alone (proxy) still passes: it is only optimistic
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
  it("lets the forgot and reset pages through without a session (the emailed link must work)", async () => {
    for (const p of ["/admin/login", "/admin/forgot", "/admin/reset"]) {
      expect((await proxy(req(p))).headers.get("location")).toBeNull();
    }
    expect((await proxy(req("/admin/reset/../orders"))).status).toBe(307); // normalised by the URL parser, still not a bypass target
  });
  it("does not open look-alike paths", async () => {
    for (const p of ["/admin/resetx", "/admin/forgot/x", "/admin/reset/orders"]) {
      expect((await proxy(req(p))).status).toBe(307);
    }
  });
  it("lets the login page and valid sessions through", async () => {
    expect((await proxy(req("/admin/login"))).headers.get("location")).toBeNull();
    const res = await proxy(req("/admin/orders", await createSession()));
    expect(res.headers.get("location")).toBeNull();
  });
});
