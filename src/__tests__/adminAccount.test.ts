// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { changeAccount, hashToken, isResetTokenValid, requestPasswordReset, resetPassword, RESET_TTL_MS } from "@/lib/adminAccount";
import { AdminStorageMissing } from "@/data/helpers";
import { attemptLogin, createSession, hashPassword, verifyPassword, verifySession } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { setupStore } from "./api.helpers";

let ctx: Awaited<ReturnType<typeof setupStore>>;
let mailDir: string;
const now = new Date("2026-12-18T10:00:00Z");
const LOG = () => readFile(path.join(mailDir, "mail.log"), "utf8").catch(() => "");
const tokenFromLog = async () => /token=([\w-]+)/.exec(await LOG())?.[1] ?? "";

beforeEach(async () => {
  ctx = await setupStore();
  mailDir = await mkdtemp(path.join(tmpdir(), "mff-mail-"));
  process.env.DATA_DIR = mailDir;
  process.env.SESSION_SECRET = "x".repeat(40);
  process.env.ADMIN_PASSWORD_HASH = hashPassword("correct horse battery");
  process.env.ADMIN_EMAIL = "owner@example.com";
  process.env.SITE_URL = "https://shop.example.com/";
  delete process.env.RESEND_API_KEY;
});
afterEach(async () => {
  for (const k of ["DATA_DIR", "SESSION_SECRET", "ADMIN_PASSWORD_HASH", "ADMIN_EMAIL", "SITE_URL", "RESEND_API_KEY", "ADMIN_USERNAME"]) delete process.env[k];
  vi.restoreAllMocks();
  await ctx.cleanup();
  await rm(mailDir, { recursive: true, force: true });
});

describe("forgot password", () => {
  it("emails a single-use link built from SITE_URL, storing only the token's hash", async () => {
    expect(await requestPasswordReset("ADMIN", "1.1.1.1", now)).toEqual({ ok: true });
    const log = await LOG();
    expect(log).toContain("To: owner@example.com");
    const token = await tokenFromLog();
    expect(log).toContain(`https://shop.example.com/admin/reset?token=${token}`);
    const c = (await ctx.store.getAdminCredentials())!;
    expect(c.resetTokenHash).toBe(hashToken(token));
    expect(JSON.stringify(c)).not.toContain(token);
    expect(c.resetExpiresAt).toBe(new Date(now.getTime() + RESET_TTL_MS).toISOString());
  });
  it("also works by email address", async () => {
    await requestPasswordReset("Owner@Example.com", "1.1.1.1", now);
    expect(await tokenFromLog()).not.toBe("");
  });
  it("unknown account: same answer, no mail, no record", async () => {
    expect(await requestPasswordReset("stranger", "1.1.1.1", now)).toEqual({ ok: true });
    expect(await LOG()).toBe("");
    expect(await ctx.store.getAdminCredentials()).toBeNull();
  });
  it("without ADMIN_EMAIL: neutral answer, server warning, no mail", async () => {
    delete process.env.ADMIN_EMAIL;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await requestPasswordReset("admin", "1.1.1.1", now)).toEqual({ ok: true });
    expect(warn).toHaveBeenCalled();
    expect(await LOG()).toBe("");
  });
  it("never builds the link from the request; in production without SITE_URL it does not send", async () => {
    delete process.env.SITE_URL;
    vi.stubEnv("NODE_ENV", "production");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await requestPasswordReset("admin", "1.1.1.1", now)).toEqual({ ok: true });
    expect(err).toHaveBeenCalled();
    expect(await LOG()).toBe("");
    vi.unstubAllEnvs();
  });
  it("3 per hour per IP; per-account limit counts only real sends", async () => {
    for (let i = 0; i < 3; i++) expect((await requestPasswordReset("nobody", "9.9.9.9", now)).ok).toBe(true);
    expect(await requestPasswordReset("admin", "9.9.9.9", now)).toMatchObject({ ok: false });
    // unknown names from many IPs do not use up the owner's account quota
    for (let i = 0; i < 6; i++) await requestPasswordReset("nobody", `7.7.7.${i}`, now);
    for (let i = 0; i < 3; i++) await requestPasswordReset("admin", `8.8.8.${i}`, now);
    expect(((await LOG()).match(/^To:/gm) ?? []).length).toBe(3);
    await requestPasswordReset("admin", "8.8.8.9", now); // 4th real send: silently refused
    expect(((await LOG()).match(/^To:/gm) ?? []).length).toBe(3);
    await requestPasswordReset("admin", "8.8.8.9", new Date(now.getTime() + 61 * 60_000));
    expect(((await LOG()).match(/^To:/gm) ?? []).length).toBe(4);
  });
});

describe("reset", () => {
  const issue = async () => {
    await requestPasswordReset("admin", "1.1.1.1", now);
    return tokenFromLog();
  };
  it("sets the new password, is single use, and kills old sessions and the env password", async () => {
    const token = await issue();
    const old = await createSession(0);
    expect(await verifySession(old)).not.toBeNull();
    expect(await isResetTokenValid(token, now)).toBe(true);
    expect(await resetPassword(token, "a brand new password", "1.1.1.1", now)).toEqual({ ok: true });
    expect(await verifySession(old)).toBeNull();
    expect(await isResetTokenValid(token, now)).toBe(false);
    expect(await resetPassword(token, "another password 123", "1.1.1.1", now)).toMatchObject({ ok: false });
    expect((await attemptLogin("admin", "correct horse battery", "2.2.2.2", now)).ok).toBe(false); // env password revoked
    expect((await attemptLogin("admin", "a brand new password", "2.2.2.2", now)).ok).toBe(true);
    const c = (await ctx.store.getAdminCredentials())!;
    expect(c.resetTokenHash).toBeUndefined();
    expect(c.sv).toBe(1);
  });
  it("two simultaneous submissions: exactly one wins", async () => {
    const token = await issue();
    const rs = await Promise.all([
      resetPassword(token, "first new password!", "1.1.1.1", now),
      resetPassword(token, "second new password", "1.1.1.2", now),
    ]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
  });
  it("rejects expired, wrong and empty tokens", async () => {
    const token = await issue();
    const late = new Date(now.getTime() + RESET_TTL_MS + 1000);
    expect(await resetPassword(token, "a brand new password", "1.1.1.1", late)).toMatchObject({ ok: false });
    expect(await isResetTokenValid(token, late)).toBe(false);
    expect(await resetPassword("wrong", "a brand new password", "1.1.1.1", now)).toMatchObject({ ok: false });
    expect(await resetPassword("", "a brand new password", "1.1.1.1", now)).toMatchObject({ ok: false });
    expect((await attemptLogin("admin", "correct horse battery", "2.2.2.2", now)).ok).toBe(true); // untouched
  });
  it("a newer link replaces the older one", async () => {
    const first = await issue();
    await requestPasswordReset("admin", "1.1.1.2", now);
    const log = await LOG();
    const second = [...log.matchAll(/token=([\w-]+)/g)].at(-1)![1];
    expect(second).not.toBe(first);
    expect(await resetPassword(first, "a brand new password", "1.1.1.1", now)).toMatchObject({ ok: false });
    expect(await resetPassword(second, "a brand new password", "1.1.1.1", now)).toEqual({ ok: true });
  });
  it("enforces the 12 character minimum and rate limits submissions per IP", async () => {
    const token = await issue();
    expect(await resetPassword(token, "short", "1.1.1.1", now)).toMatchObject({ ok: false, error: expect.stringMatching(/12/) });
    for (let i = 0; i < 5; i++) await resetPassword("bad", "a brand new password", "5.5.5.5", now);
    expect(await resetPassword(token, "a brand new password", "5.5.5.5", now)).toMatchObject({ ok: false, error: expect.stringMatching(/Too many/) });
  });
});

describe("lost-update races", () => {
  it("forgot-password does not write an old password/sv back over a reset that lands mid-request", async () => {
    // seed a record, then make a password change land right after forgot-password reads the account
    await ctx.store.saveAdminCredentials({ username: "admin", email: "owner@example.com", passwordHash: hashPassword("correct horse battery"), sv: 0 });
    const real = ctx.store.updateAdminCredentials.bind(ctx.store);
    let first = true;
    ctx.store.updateAdminCredentials = async (rev, next) => {
      if (first) {
        first = false;
        const cur = (await ctx.store.getAdminCredentials())!;
        await real(rev, { ...cur, passwordHash: hashPassword("racing new password"), sv: cur.sv + 1 }); // lands mid-flight
      }
      return real(rev, next);
    };
    await requestPasswordReset("admin", "1.1.1.1", now);
    const c = (await ctx.store.getAdminCredentials())!;
    expect(c.sv).toBe(1);
    expect(verifyPassword("racing new password", c.passwordHash)).toBe(true);
    expect(c.resetTokenHash).toBe(hashToken(await tokenFromLog())); // retried against the fresh record
  });
  it("Account save refuses (and writes nothing) when the account changed since it was read", async () => {
    await ctx.store.saveAdminCredentials({ username: "admin", email: "owner@example.com", passwordHash: hashPassword("correct horse battery"), sv: 0 });
    const real = ctx.store.updateAdminCredentials.bind(ctx.store);
    ctx.store.updateAdminCredentials = async (rev, next) => {
      const cur = (await ctx.store.getAdminCredentials())!;
      await real(rev, { ...cur, sv: cur.sv + 1, passwordHash: hashPassword("racing new password") });
      return real(rev, next);
    };
    const r = await changeAccount({ currentPassword: "correct horse battery", username: "owner", email: "me@example.com" }, "1.1.1.1", now);
    expect(r).toMatchObject({ ok: false });
    const c = (await ctx.store.getAdminCredentials())!;
    expect(c.username).toBe("admin");
    expect(c.sv).toBe(1);
  });
  it("Account save before migration 0002 shows a clear message instead of throwing", async () => {
    ctx.store.createAdminCredentials = async () => {
      throw new AdminStorageMissing();
    };
    const r = await changeAccount({ currentPassword: "correct horse battery", username: "owner", email: "me@example.com" }, "1.1.1.1", now);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("migration 0002") });
  });
  it("a store error while rate limiting does not throw out of forgot/reset", async () => {
    ctx.store.hit = async () => {
      throw new Error("db down");
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await requestPasswordReset("admin", "1.1.1.1", now)).toEqual({ ok: true });
    expect(await resetPassword("t", "a brand new password", "1.1.1.1", now)).toMatchObject({ ok: false });
  });
});

describe("account settings", () => {
  const input = { currentPassword: "correct horse battery", username: "owner", email: "me@example.com" };
  it("needs the current password", async () => {
    expect(await changeAccount({ ...input, currentPassword: "nope" }, "1.1.1.1", now)).toEqual({ ok: false, error: "Current password is wrong" });
    expect(await ctx.store.getAdminCredentials()).toBeNull();
  });
  it("changes username and email without killing sessions", async () => {
    const r = await changeAccount(input, "1.1.1.1", now);
    expect(r).toEqual({ ok: true, sv: 0, passwordChanged: false });
    expect(await verifySession(await createSession(0))).not.toBeNull();
    expect((await attemptLogin("owner", "correct horse battery", "2.2.2.2", now)).ok).toBe(true);
  });
  it("changing the password bumps the session version and clears a pending reset", async () => {
    await requestPasswordReset("admin", "1.1.1.1", now);
    const old = await createSession(0);
    const r = await changeAccount({ ...input, newPassword: "another long password" }, "1.1.1.1", now);
    expect(r).toEqual({ ok: true, sv: 1, passwordChanged: true });
    expect(await verifySession(old)).toBeNull();
    expect(await verifySession(await createSession(1))).not.toBeNull();
    expect((await ctx.store.getAdminCredentials())!.resetTokenHash).toBeUndefined();
  });
  it("validates inputs", async () => {
    expect(await changeAccount({ ...input, username: "a b" }, "1.1.1.1", now)).toMatchObject({ ok: false });
    expect(await changeAccount({ ...input, email: "nope" }, "1.1.1.1", now)).toMatchObject({ ok: false });
    expect(await changeAccount({ ...input, newPassword: "short" }, "1.1.1.1", now)).toMatchObject({ ok: false });
  });
});

describe("sendMail (Resend)", () => {
  const mail = { to: "o@x.np", subject: "s", text: "t" };
  it("posts to the Resend API with a bearer key and the default sender", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendMail(mail, { apiKey: "re_123", fetch: fetch as unknown as typeof globalThis.fetch })).toEqual({ ok: true });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer re_123");
    expect(JSON.parse(init.body as string)).toMatchObject({ from: "onboarding@resend.dev", to: ["o@x.np"] });
  });
  it("treats non-2xx as a failure without logging the body", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("{}", { status: 403 }));
    expect(await sendMail(mail, { apiKey: "k", fetch: fetch as unknown as typeof globalThis.fetch })).toEqual({ ok: false });
    expect(JSON.stringify(err.mock.calls)).not.toContain("\"t\"");
  });
  it("in production without a key it fails and writes no file", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendMail(mail)).toEqual({ ok: false });
    expect(await LOG()).toBe("");
    vi.unstubAllEnvs();
  });
});
