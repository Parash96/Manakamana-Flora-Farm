// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupStore } from "./api.helpers";

const jar = new Map<string, { value: string; opts?: Record<string, unknown> }>();
let reqHeaders = new Headers({ "x-forwarded-for": "9.9.9.9" });
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)!.value } : undefined),
    set: (n: string, v: string, opts?: Record<string, unknown>) => void jar.set(n, { value: v, opts }),
    delete: (n: string) => void jar.delete(n),
  }),
  headers: async () => reqHeaders,
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
}));
const sent: Array<{ to: string; subject: string; text: string }> = [];
vi.mock("@/lib/mail", () => ({
  sendMail: vi.fn(async (m: { to: string; subject: string; text: string }) => (sent.push(m), { ok: true })),
  mailConfigured: vi.fn(() => true),
}));

import * as a from "@/app/[lang]/account/actions";
import { sendCustomerReset } from "@/app/admin/customerActions";
import { mailConfigured } from "@/lib/mail";
import { createSession, SESSION_COOKIE, hashPassword } from "@/lib/auth";
import { getCustomer, CUSTOMER_COOKIE, ACCOUNT_HINT_COOKIE } from "@/lib/customerSession";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const redirected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    const m = /^NEXT_REDIRECT:(.*)$/.exec((e as Error).message);
    if (m) return m[1];
    throw e;
  }
  return null;
};
let ctx: Awaited<ReturnType<typeof setupStore>>;
const signup = (o: Record<string, string> = {}) =>
  a.signupAction(undefined, form({ lang: "en", name: "Sita Rai", email: "sita@example.com", password: "correct horse", confirm: "correct horse", ...o }));

beforeEach(async () => {
  ctx = await setupStore();
  jar.clear();
  sent.length = 0;
  reqHeaders = new Headers({ "x-forwarded-for": "9.9.9.9" });
  process.env.SESSION_SECRET = "s".repeat(40);
  process.env.SITE_URL = "https://shop.example";
  vi.mocked(mailConfigured).mockReturnValue(true);
});
afterEach(async () => {
  delete process.env.SESSION_SECRET;
  delete process.env.SITE_URL;
  await ctx.cleanup();
});

describe("signup action", () => {
  it("creates the account, sets the session cookie (httpOnly, Lax, 30 days) and the non-httpOnly hint, then redirects", async () => {
    expect(await redirected(signup())).toBe("/account");
    const s = jar.get(CUSTOMER_COOKIE)!;
    expect(s.opts).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 24 * 3600 });
    expect(jar.get(ACCOUNT_HINT_COOKIE)!.opts).toMatchObject({ httpOnly: false, path: "/" });
    expect(jar.get(ACCOUNT_HINT_COOKIE)!.value).toBe("1"); // no personal data
    expect((await getCustomer())?.email).toBe("sita@example.com");
    expect(sent).toHaveLength(1);
  });
  it("mismatched passwords and a taken email come back as localised messages; the Nepali page answers in Nepali", async () => {
    expect(await signup({ confirm: "different" })).toMatchObject({ error: "The two passwords do not match.", values: { email: "sita@example.com", name: "Sita Rai" } });
    await redirected(signup());
    jar.clear();
    const dup = await signup();
    expect(dup?.error).toMatch(/already exists/);
    const ne = await signup({ lang: "ne", confirm: "different" });
    expect(ne?.error).toMatch(/[ऀ-ॿ]/);
  });
  it("redirects only to a same-site next, else to the account page", async () => {
    expect(await redirected(signup({ next: "/checkout" }))).toBe("/checkout");
    jar.clear();
    expect(await redirected(signup({ email: "b@x.co", next: "https://evil.com" }))).toBe("/account");
    jar.clear();
    expect(await redirected(signup({ email: "c@x.co", lang: "ne", next: "//evil.com" }))).toBe("/ne/account");
  });
  it("says 'unavailable' (and creates nothing) when there is no signing secret", async () => {
    delete process.env.SESSION_SECRET;
    expect((await signup())?.error).toMatch(/not available/);
    expect(await ctx.store.listCustomers()).toEqual([]);
  });
});

describe("login / logout actions", () => {
  beforeEach(async () => {
    await redirected(signup());
    jar.clear();
  });
  it("wrong credentials: one generic message and no cookie", async () => {
    const r = await a.loginAction(undefined, form({ lang: "en", email: "sita@example.com", password: "nope nope" }));
    expect(r).toEqual({ error: "Wrong email or password.", values: { email: "sita@example.com" } });
    expect((await a.loginAction(undefined, form({ lang: "en", email: "ghost@example.com", password: "nope nope" })))?.error).toBe(r?.error);
    expect(JSON.stringify(r)).not.toContain("nope nope"); // passwords are never echoed back
    expect(jar.has(CUSTOMER_COOKIE)).toBe(false);
  });
  it("right credentials: cookies set, redirect to next", async () => {
    expect(await redirected(a.loginAction(undefined, form({ lang: "en", email: "SITA@example.com", password: "correct horse", next: "/checkout" })))).toBe("/checkout");
    expect(jar.has(CUSTOMER_COOKIE)).toBe(true);
    expect(jar.has(ACCOUNT_HINT_COOKIE)).toBe(true);
  });
  it("logout clears both cookies and goes home (POST/action only)", async () => {
    await redirected(a.loginAction(undefined, form({ lang: "en", email: "sita@example.com", password: "correct horse" })));
    expect(await redirected(a.logoutAction(form({ lang: "ne" })))).toBe("/ne");
    expect(jar.has(CUSTOMER_COOKIE)).toBe(false);
    expect(jar.has(ACCOUNT_HINT_COOKIE)).toBe(false);
    expect(await getCustomer()).toBeNull();
  });
});

describe("forgot / reset actions", () => {
  it("forgot always says the neutral message; with no mail provider in production it says to contact us", async () => {
    await redirected(signup());
    sent.length = 0;
    const known = await a.forgotAction(undefined, form({ lang: "en", email: "sita@example.com" }));
    const unknown = await a.forgotAction(undefined, form({ lang: "en", email: "ghost@example.com" }));
    expect(known).toEqual(unknown); // same answer whether or not the account exists
    expect(known?.message).toMatch(/If an account exists/);
    expect(sent).toHaveLength(1);
    vi.mocked(mailConfigured).mockReturnValue(false);
    expect((await a.forgotAction(undefined, form({ lang: "en", email: "sita@example.com" })))?.error).toMatch(/contact us/i);
  });
  it("reset: mismatched passwords, a bad token, then success redirects to login and kills the old session", async () => {
    await redirected(signup());
    const oldCookie = jar.get(CUSTOMER_COOKIE)!.value;
    sent.length = 0;
    await a.forgotAction(undefined, form({ lang: "en", email: "sita@example.com" }));
    const token = /token=([\w-]+)/.exec(sent[0].text)![1];
    expect((await a.resetAction(undefined, form({ lang: "en", token, password: "new password 1", confirm: "x" })))?.error).toMatch(/do not match/);
    expect((await a.resetAction(undefined, form({ lang: "en", token: "bad", password: "new password 1", confirm: "new password 1" })))?.error).toMatch(/invalid or has expired/);
    expect(await redirected(a.resetAction(undefined, form({ lang: "ne", token, password: "new password 1", confirm: "new password 1" })))).toBe("/ne/account/login?reset=1");
    jar.set(CUSTOMER_COOKIE, { value: oldCookie });
    expect(await getCustomer()).toBeNull(); // old session invalid
    expect(await redirected(a.loginAction(undefined, form({ lang: "en", email: "sita@example.com", password: "new password 1" })))).toBe("/account");
  });
});

describe("claim / profile / resend actions", () => {
  it("need a login; claim reports one neutral error for a wrong total", async () => {
    expect(await redirected(a.claimAction(undefined, form({ lang: "en", order: "MFF-20261222-0001", total: "1" })))).toBe("/account/login");
    await redirected(signup());
    // still unverified: claiming is refused in both languages
    expect((await a.claimAction(undefined, form({ lang: "en", order: "MFF-20261222-0001", total: "1" })))?.error).toBe("Verify your email first to add earlier orders.");
    expect((await a.claimAction(undefined, form({ lang: "ne", order: "MFF-20261222-0001", total: "1" })))?.error).toMatch(/प्रमाणित/);
    const c = (await ctx.store.getCustomerByEmail("sita@example.com"))!;
    expect(await ctx.store.updateCustomer(c.rev ?? 0, { ...c, verified: true })).toBe(true);
    expect((await a.claimAction(undefined, form({ lang: "en", order: "MFF-20261222-0001", total: "1" })))?.error).toMatch(/could not match/);
    expect((await a.profileAction(undefined, form({ lang: "en", name: "Sita B", phone: "9801234567" })))?.message).toBe("Saved.");
    expect((await ctx.store.getCustomerByEmail("sita@example.com"))).toMatchObject({ name: "Sita B", phone: "+9779801234567" });
    expect((await a.profileAction(undefined, form({ lang: "en", name: "X", phone: "" })))?.error).toMatch(/name/);
    expect((await a.resendVerifyAction(undefined, form({ lang: "en" })))?.message).toMatch(/sent the link again/);
  });
});

describe("admin: send reset email", () => {
  it("requires an admin session as its first step", async () => {
    await redirected(signup());
    const c = (await ctx.store.getCustomerByEmail("sita@example.com"))!;
    sent.length = 0;
    await expect(sendCustomerReset(c.id)).rejects.toThrow("Unauthorized");
    expect(sent).toHaveLength(0);
  });
  it("sends a reset link to the customer for a signed-in admin, and says so when mail is not set up", async () => {
    await redirected(signup());
    const c = (await ctx.store.getCustomerByEmail("sita@example.com"))!;
    process.env.ADMIN_PASSWORD_HASH = hashPassword("pw");
    jar.set(SESSION_COOKIE, { value: await createSession() });
    sent.length = 0;
    expect(await sendCustomerReset(c.id)).toEqual({ ok: true });
    expect(sent[0].to).toBe("sita@example.com");
    expect(sent[0].text).toContain("/account/reset?token=");
    vi.mocked(mailConfigured).mockReturnValue(false);
    expect((await sendCustomerReset(c.id)).ok).toBe(false);
    delete process.env.ADMIN_PASSWORD_HASH;
  });
});
