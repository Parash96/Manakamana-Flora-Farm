// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { getStore } from "@/data/store";
import type { Order } from "@/data/types";
import { setupStore } from "./api.helpers";
import { hashToken } from "@/lib/adminAccount";
import {
  claimOrder, isCustomerResetTokenValid, linkOrdersByEmail, logIn, parseTotal, requestPasswordReset, resendVerification,
  resetPassword, signUp, toAccountOrder, verifyEmail, normalizeEmail, emailKey, passwordProblem, MAX_PASSWORD_LENGTH,
} from "@/lib/customerAccount";
import { createCustomerSession, customerFromCookie, readCustomerSession, customerKey } from "@/lib/customerSession";
import { SignJWT } from "jose";

const sent: Array<{ to: string; subject: string; text: string }> = [];
vi.mock("@/lib/mail", () => ({
  sendMail: vi.fn(async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
    return { ok: true };
  }),
  mailConfigured: () => true,
}));

const NOW = new Date("2026-12-22T10:00:00Z");
const at = (min: number) => new Date(NOW.getTime() + min * 60_000);
const tokenIn = (mail: { text: string }) => /token=([\w-]+)/.exec(mail.text)![1];
let ctx: Awaited<ReturnType<typeof setupStore>>;

async function register(email = "Sita@Example.com", password = "correct horse", ip = "1.1.1.1", name = "Sita Rai") {
  const r = await signUp({ email, password, name, phone: "9812345678" }, ip, "en", NOW);
  if (!r.ok) throw new Error(r.error);
  return r.customer;
}
const orderOf = (over: Partial<Order> = {}): Omit<Order, "id" | "createdAt"> => ({
  name: "Sita", phone: "9812345678", email: "sita@example.com", address: "x", area: "Pokhara", deliveryDate: "2027-01-01",
  payment: "Cash on Delivery", items: [{ productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 2, lineTotal: 200 }],
  subtotal: 200, delivery: "by-distance", status: "new", telegramSent: true, lang: "en", ...over,
});

beforeEach(async () => {
  ctx = await setupStore();
  sent.length = 0;
  process.env.SESSION_SECRET = "s".repeat(40);
  process.env.SITE_URL = "https://shop.example";
});
afterEach(async () => {
  delete process.env.SESSION_SECRET;
  delete process.env.CUSTOMER_SESSION_SECRET;
  delete process.env.SITE_URL;
  await ctx.cleanup();
});

describe("email and password rules", () => {
  it("normalises email: trim + lower-case", () => {
    expect(normalizeEmail("  Sita@Example.COM ")).toBe("sita@example.com");
  });
  it("needs 8..128 characters (not the admin's 12)", () => {
    expect(passwordProblem("1234567")).toBe("weak");
    expect(passwordProblem("12345678")).toBeNull();
    expect(passwordProblem("x".repeat(MAX_PASSWORD_LENGTH))).toBeNull();
    expect(passwordProblem("x".repeat(MAX_PASSWORD_LENGTH + 1))).toBe("long");
  });
  it("rate-limit keys never contain the address", () => {
    expect(emailKey("sita@example.com")).toHaveLength(16);
    expect(emailKey("sita@example.com")).not.toContain("sita");
  });
});

describe("sign up", () => {
  it("creates an unverified account with a hashed password, a normalised email, and mails a verify link", async () => {
    const c = await register();
    expect(c.email).toBe("sita@example.com");
    expect(c.verified).toBe(false);
    expect(c.passwordHash).toMatch(/^scrypt\$/);
    expect(c.passwordHash).not.toContain("correct horse");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("sita@example.com");
    expect(sent[0].text).toContain("https://shop.example/account/verify?token=");
  });
  it("the Nepali account gets a Nepali mail with a /ne link", async () => {
    await signUp({ email: "a@b.co", password: "12345678", name: "Asha" }, "1.1.1.1", "ne", NOW);
    expect(sent[0].text).toContain("https://shop.example/ne/account/verify?token=");
    expect(sent[0].subject).toMatch(/[ऀ-ॿ]/);
  });
  it("rejects bad input and a duplicate email (any case)", async () => {
    expect(await signUp({ email: "nope", password: "12345678", name: "Sita" }, "1.1.1.1", "en", NOW)).toEqual({ ok: false, error: "email" });
    expect(await signUp({ email: "a@b.co", password: "1234567", name: "Sita" }, "1.1.1.1", "en", NOW)).toEqual({ ok: false, error: "weak" });
    expect(await signUp({ email: "a@b.co", password: "12345678", name: "S" }, "1.1.1.1", "en", NOW)).toEqual({ ok: false, error: "name" });
    expect(await signUp({ email: "a@b.co", password: "12345678", name: "Sita", phone: "12" }, "1.1.1.1", "en", NOW)).toEqual({ ok: false, error: "phone" });
    await register("sita@example.com");
    expect(await signUp({ email: "SITA@example.com", password: "12345678", name: "Other" }, "2.2.2.2", "en", NOW)).toEqual({ ok: false, error: "exists" });
  });
  it("allows 3 signups per hour per IP", async () => {
    for (let i = 0; i < 3; i++) await register(`u${i}@x.co`, "12345678", "9.9.9.9");
    expect(await signUp({ email: "u9@x.co", password: "12345678", name: "Nine" }, "9.9.9.9", "en", NOW)).toEqual({ ok: false, error: "tooMany" });
    expect((await signUp({ email: "u9@x.co", password: "12345678", name: "Nine" }, "9.9.9.9", "en", at(61))).ok).toBe(true);
  });
  it("a signup race on the same email ends as 'exists', not an error", async () => {
    const store = getStore();
    const spy = vi.spyOn(store, "getCustomerByEmail").mockResolvedValueOnce(null); // both pass the pre-check
    await register("race@x.co");
    const r = await signUp({ email: "race@x.co", password: "12345678", name: "Race" }, "3.3.3.3", "en", NOW);
    expect(r).toEqual({ ok: false, error: "exists" });
    spy.mockRestore();
  });
});

describe("log in", () => {
  it("accepts the right password, in any email case", async () => {
    await register();
    expect((await logIn(" SITA@example.com ", "correct horse", "1.1.1.1", NOW)).ok).toBe(true);
  });
  it("unknown email, wrong password and a Google-only account give the identical result", async () => {
    await register();
    await getStore().createCustomer({ id: "C-g", email: "g@x.co", name: "G", phone: "", googleSub: "sub1", verified: true, sv: 0, createdAt: NOW.toISOString() });
    const unknown = await logIn("nobody@x.co", "correct horse", "4.4.4.4", NOW);
    const wrong = await logIn("sita@example.com", "wrong password", "4.4.4.4", NOW);
    const googleOnly = await logIn("g@x.co", "correct horse", "4.4.4.4", NOW);
    expect(unknown).toEqual({ ok: false, error: "wrong" });
    expect(wrong).toEqual(unknown);
    expect(googleOnly).toEqual(unknown);
  });
  it("an over-long password is refused without being accepted", async () => {
    await register();
    expect(await logIn("sita@example.com", "x".repeat(5000), "4.4.4.4", NOW)).toEqual({ ok: false, error: "wrong" });
  });
  it("limits per IP and per email address", async () => {
    await register();
    for (let i = 0; i < 8; i++) expect(await logIn("sita@example.com", "bad", `5.5.5.${i}`, NOW)).toEqual({ ok: false, error: "wrong" });
    expect(await logIn("sita@example.com", "correct horse", "6.6.6.6", NOW)).toEqual({ ok: false, error: "tooMany" });
    for (let i = 0; i < 10; i++) await logIn("x@y.co", "bad", "7.7.7.7", NOW);
    expect(await logIn("sita2@example.com", "bad", "7.7.7.7", NOW)).toEqual({ ok: false, error: "tooMany" });
  });
  it("buckets hold a hash, never the address", async () => {
    await register();
    await logIn("sita@example.com", "bad", "8.8.8.8", NOW);
    const raw = JSON.stringify(await (await import("node:fs/promises")).readFile(`${(getStore() as unknown as { dir: string }).dir}/rate_hits.json`, "utf8"));
    expect(raw).not.toContain("sita@example.com");
  });
});

describe("verification tokens", () => {
  it("verifies once; the token is single use and only its hash is stored", async () => {
    const c = await register();
    const token = tokenIn(sent[0]);
    const file = await (await import("node:fs/promises")).readFile(`${(getStore() as unknown as { dir: string }).dir}/customer_tokens.json`, "utf8");
    expect(file).not.toContain(token);
    expect(file).toContain(hashToken(token));
    const r = await verifyEmail(token, at(5));
    expect(r.ok && r.customer.verified).toBe(true);
    expect((await getStore().getCustomerById(c.id))!.verified).toBe(true);
    expect(await verifyEmail(token, at(6))).toEqual({ ok: false, error: "tokenBad" });
  });
  it("expires after 24 hours", async () => {
    await register();
    expect(await verifyEmail(tokenIn(sent[0]), at(24 * 60 + 1))).toEqual({ ok: false, error: "tokenBad" });
  });
  it("a verify token cannot be used as a reset token (purpose is enforced)", async () => {
    await register();
    expect(await resetPassword(tokenIn(sent[0]), "brand new pw", "1.1.1.1", at(1))).toEqual({ ok: false, error: "tokenBad" });
  });
  it("resend is limited to 3 per hour and does nothing for a verified account", async () => {
    const c = await register();
    for (let i = 0; i < 3; i++) expect((await resendVerification(c.id, "en", at(1))).ok).toBe(true);
    expect(await resendVerification(c.id, "en", at(2))).toEqual({ ok: false, error: "tooMany" });
    await verifyEmail(tokenIn(sent[sent.length - 1]), at(3));
    sent.length = 0;
    expect((await resendVerification(c.id, "en", at(70))).ok).toBe(true);
    expect(sent).toHaveLength(0);
  });
});

describe("forgot password", () => {
  it("answers the same for known and unknown addresses, and only mails the real one", async () => {
    await register();
    sent.length = 0;
    const known = await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW);
    const unknown = await requestPasswordReset("nobody@example.com", "1.1.1.1", "en", NOW);
    const bad = await requestPasswordReset("not an email", "1.1.1.1", "en", NOW);
    expect(known).toEqual({ ok: true });
    expect(unknown).toEqual(known);
    expect(bad).toEqual(known);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("https://shop.example/account/reset?token=");
  });
  it("counts only real sends against the account limit; unknown addresses cannot burn it", async () => {
    await register();
    sent.length = 0;
    for (let i = 0; i < 4; i++) await requestPasswordReset("ghost@x.co", `2.2.2.${i}`, "en", NOW);
    for (let i = 0; i < 5; i++) await requestPasswordReset("sita@example.com", `3.3.3.${i}`, "en", NOW);
    expect(sent).toHaveLength(3); // account limit is 3 per hour
  });
  it("per-IP limit is the only visible failure", async () => {
    for (let i = 0; i < 5; i++) expect((await requestPasswordReset("a@b.co", "1.2.3.4", "en", NOW)).ok).toBe(true);
    expect(await requestPasswordReset("a@b.co", "1.2.3.4", "en", NOW)).toEqual({ ok: false, error: "tooMany" });
  });
  it("a global daily cap stops mail without telling the caller", async () => {
    await register();
    sent.length = 0;
    const store = getStore();
    for (let i = 0; i < 250; i++) await store.hit("mail:day", 250, 86_400_000, NOW);
    expect(await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW)).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
  });
});

describe("reset password", () => {
  it("the link page check does not consume; only the password POST does; second use fails", async () => {
    await register();
    await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW);
    const token = tokenIn(sent[sent.length - 1]);
    for (let i = 0; i < 3; i++) expect(await isCustomerResetTokenValid(token, at(1))).toBe(true); // scanner prefetches
    const r = await resetPassword(token, "a brand new pw", "1.1.1.1", at(2));
    expect(r.ok).toBe(true);
    expect(await isCustomerResetTokenValid(token, at(3))).toBe(false);
    expect(await resetPassword(token, "another new pw!", "1.1.1.1", at(4))).toEqual({ ok: false, error: "tokenBad" });
  });
  it("expires after one hour", async () => {
    await register();
    await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW);
    expect(await resetPassword(tokenIn(sent[sent.length - 1]), "a brand new pw", "1.1.1.1", at(61))).toEqual({ ok: false, error: "tokenBad" });
  });
  it("a newer request kills the earlier link", async () => {
    await register();
    await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW);
    await requestPasswordReset("sita@example.com", "1.1.1.2", "en", at(1));
    const [first, second] = sent.filter((m) => m.subject.toLowerCase().includes("reset")).map(tokenIn);
    expect(await resetPassword(first, "a brand new pw", "1.1.1.1", at(2))).toEqual({ ok: false, error: "tokenBad" });
    expect((await resetPassword(second, "a brand new pw", "1.1.1.1", at(2))).ok).toBe(true);
  });
  it("checks the password rules and keeps the link alive when the new password is too short", async () => {
    await register();
    await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW);
    const token = tokenIn(sent[sent.length - 1]);
    expect(await resetPassword(token, "short", "1.1.1.1", at(1))).toEqual({ ok: false, error: "weak" });
    expect((await resetPassword(token, "long enough pw", "1.1.1.1", at(2))).ok).toBe(true);
  });
  it("changes the password, verifies the account, and invalidates old sessions (session version)", async () => {
    const c = await register();
    const oldCookie = await createCustomerSession(c.id, c.sv);
    expect((await customerFromCookie(oldCookie))?.id).toBe(c.id);
    await requestPasswordReset("sita@example.com", "1.1.1.1", "en", NOW);
    const r = await resetPassword(tokenIn(sent[sent.length - 1]), "a brand new pw", "1.1.1.1", at(1));
    expect(r.ok).toBe(true);
    expect(await customerFromCookie(oldCookie)).toBeNull();
    expect((await getStore().getCustomerById(c.id))!.verified).toBe(true);
    expect((await logIn("sita@example.com", "correct horse", "1.1.1.1", at(2))).ok).toBe(false);
    const ok = await logIn("sita@example.com", "a brand new pw", "1.1.1.1", at(2));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect((await customerFromCookie(await createCustomerSession(ok.customer.id, ok.customer.sv)))?.id).toBe(c.id);
  });
});

describe("customer session", () => {
  it("returns FRESH name/email/verified from the store, never from the token", async () => {
    const c = await register();
    const cookie = await createCustomerSession(c.id, c.sv);
    expect(await customerFromCookie(cookie)).toEqual({ id: c.id, email: "sita@example.com", name: "Sita Rai", verified: false });
    await verifyEmail(tokenIn(sent[0]), at(1));
    expect((await customerFromCookie(cookie))?.verified).toBe(true);
    const [, payload] = cookie.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    expect(Object.keys(claims).sort()).toEqual(["aud", "exp", "iat", "sub", "sv", "typ"]);
    expect(claims).not.toHaveProperty("role");
    expect(JSON.stringify(claims)).not.toContain("sita");
  });
  it("rejects tampered, expired, wrong-audience, admin-style and missing cookies; fails closed on store errors", async () => {
    const c = await register();
    const good = await createCustomerSession(c.id, c.sv);
    expect(await readCustomerSession(good.slice(0, -2) + "xx")).toBeNull();
    expect(await readCustomerSession(undefined)).toBeNull();
    const key = customerKey()!;
    const noAud = await new SignJWT({ typ: "customer", sv: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject(c.id).setExpirationTime("1h").sign(key);
    expect(await readCustomerSession(noAud)).toBeNull();
    const expired = await new SignJWT({ typ: "customer", sv: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject(c.id).setAudience("customer").setIssuedAt(1).setExpirationTime(2).sign(key);
    expect(await readCustomerSession(expired)).toBeNull();
    // a token signed with the raw SESSION_SECRET (the admin's key) is not accepted
    const adminKey = new TextEncoder().encode("s".repeat(40));
    const viaAdminKey = await new SignJWT({ typ: "customer", sv: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject(c.id).setAudience("customer").setExpirationTime("1h").sign(adminKey);
    expect(await readCustomerSession(viaAdminKey)).toBeNull();
    vi.spyOn(getStore(), "getCustomerById").mockRejectedValueOnce(new Error("db down"));
    expect(await customerFromCookie(good)).toBeNull();
  });
  it("an unknown customer id or stale sv is null; no secret means no session", async () => {
    const c = await register();
    expect(await customerFromCookie(await createCustomerSession("C-ghost", 0))).toBeNull();
    expect(await customerFromCookie(await createCustomerSession(c.id, 5))).toBeNull();
    const good = await createCustomerSession(c.id, c.sv);
    delete process.env.SESSION_SECRET;
    expect(await customerFromCookie(good)).toBeNull();
  });
  it("CUSTOMER_SESSION_SECRET overrides the derived key", async () => {
    const c = await register();
    const before = await createCustomerSession(c.id, c.sv);
    process.env.CUSTOMER_SESSION_SECRET = "z".repeat(40);
    expect(await customerFromCookie(before)).toBeNull();
    expect((await customerFromCookie(await createCustomerSession(c.id, c.sv)))?.id).toBe(c.id);
  });
});

describe("linking past orders", () => {
  it("links by email only after verification, case-insensitively, never moving an order from another account", async () => {
    const store = getStore();
    const mine = await store.createOrder(orderOf({ email: "SITA@Example.com" }), NOW);
    const others = await store.createOrder(orderOf({ email: "sita@example.com", customerId: "C-someone-else" }), NOW);
    const unrelated = await store.createOrder(orderOf({ email: "other@x.co" }), NOW);
    const c = await register();
    expect((await store.getOrder(mine.id))!.customerId).toBeUndefined(); // unverified: nothing linked
    expect(await linkOrdersByEmail(c)).toBe(0);
    const v = await verifyEmail(tokenIn(sent[0]), at(1));
    expect(v.ok && v.linked).toBe(1);
    expect((await store.getOrder(mine.id))!.customerId).toBe(c.id);
    expect((await store.getOrder(others.id))!.customerId).toBe("C-someone-else");
    expect((await store.getOrder(unrelated.id))!.customerId).toBeUndefined();
    expect((await store.listOrdersForCustomer(c.id)).map((o) => o.id)).toEqual([mine.id]);
  });
  it("listOrdersForCustomer is newest first", async () => {
    const store = getStore();
    const a = await store.createOrder(orderOf({ customerId: "C1" }), new Date("2026-12-20T05:00:00Z"));
    const b = await store.createOrder(orderOf({ customerId: "C1" }), new Date("2026-12-21T05:00:00Z"));
    await store.createOrder(orderOf({ customerId: "C2" }), new Date("2026-12-21T06:00:00Z"));
    expect((await store.listOrdersForCustomer("C1")).map((o) => o.id)).toEqual([b.id, a.id]);
  });
});

/** Sign up and click the verify link (the last mail sent). */
async function registerVerified(email: string, ip = "1.1.1.1") {
  const c = await register(email, "12345678", ip);
  const r = await verifyEmail(tokenIn(sent[sent.length - 1]), at(1));
  if (!r.ok) throw new Error(r.error);
  return c;
}

describe("claim an order", () => {
  async function setup() {
    const store = getStore();
    const o = await store.createOrder(
      orderOf({ email: undefined, subtotal: 500, deliveryQuote: { fee: 150, vehicle: "bike", reason: "Bike", distanceKm: 2, lat: 28.2, lng: 83.9, routed: true } }),
      NOW,
    );
    const c = await registerVerified("claimer@x.co");
    return { store, o, c };
  }
  it("links the order when number and exact total (incl. delivery) match", async () => {
    const { store, o, c } = await setup();
    expect(await claimOrder(c.id, o.id, "650", "1.1.1.1", NOW)).toEqual({ ok: true, orderId: o.id });
    expect((await store.getOrder(o.id))!.customerId).toBe(c.id);
    expect((await store.listOrdersForCustomer(c.id)).map((x) => x.id)).toEqual([o.id]);
  });
  it("an unverified account cannot claim: refused with its own error and no store write (not even a rate-limit hit)", async () => {
    const { store, o } = await setup();
    const u = await register("throwaway@x.co", "12345678", "2.2.2.2");
    expect(u.verified).toBe(false);
    const writes = vi.spyOn(store, "linkOrder");
    const hits = vi.spyOn(store, "hit");
    expect(await claimOrder(u.id, o.id, "650", "2.2.2.2", NOW)).toEqual({ ok: false, error: "unverified" });
    expect(writes).not.toHaveBeenCalled();
    expect(hits).not.toHaveBeenCalled();
    expect((await store.getOrder(o.id))!.customerId).toBeUndefined();
    expect(await store.listOrdersForCustomer(u.id)).toEqual([]);
  });
  it("accepts a lower-case number and a comma/Rs prefix, rejects the subtotal alone and off-by-one totals", async () => {
    const { o, c } = await setup();
    expect(parseTotal("Rs. 1,250")).toBe(1250);
    expect(parseTotal("12.5")).toBeNull();
    expect(parseTotal("")).toBeNull();
    expect(await claimOrder(c.id, o.id, "500", "1.1.1.1", NOW)).toEqual({ ok: false, error: "claimFailed" });
    expect(await claimOrder(c.id, o.id, "651", "1.1.1.1", NOW)).toEqual({ ok: false, error: "claimFailed" });
    expect((await claimOrder(c.id, o.id.toLowerCase(), "Rs 650", "1.1.1.1", NOW)).ok).toBe(true);
  });
  it("unknown order, wrong total and an order linked to another account all give the same error", async () => {
    const { store, o, c } = await setup();
    const taken = await store.createOrder(orderOf({ customerId: "C-other", subtotal: 200 }), NOW);
    const unknown = await claimOrder(c.id, "MFF-20200101-0001", "200", "1.1.1.1", NOW);
    const wrong = await claimOrder(c.id, o.id, "1", "1.1.1.1", NOW);
    const elsewhere = await claimOrder(c.id, taken.id, "200", "1.1.1.1", NOW);
    const garbage = await claimOrder(c.id, "../../etc", "200", "1.1.1.1", NOW);
    expect(unknown).toEqual({ ok: false, error: "claimFailed" });
    expect(wrong).toEqual(unknown);
    expect(elsewhere).toEqual(unknown);
    expect(garbage).toEqual(unknown);
    expect((await store.getOrder(taken.id))!.customerId).toBe("C-other");
  });
  it("5 tries per 15 minutes per account (even the 6th correct try is refused), then it recovers", async () => {
    const { o, c } = await setup();
    for (let i = 0; i < 5; i++) expect(await claimOrder(c.id, o.id, String(i), `9.9.9.${i}`, NOW)).toEqual({ ok: false, error: "claimFailed" });
    expect(await claimOrder(c.id, o.id, "650", "9.9.9.9", NOW)).toEqual({ ok: false, error: "tooMany" });
    expect((await claimOrder(c.id, o.id, "650", "9.9.9.9", at(16))).ok).toBe(true);
  });
  it("also limits per IP across accounts, and per order across accounts and IPs", async () => {
    const { o } = await setup();
    const a = await registerVerified("a@x.co", "1.1.1.1");
    const b = await registerVerified("b@x.co", "1.1.1.2");
    for (let i = 0; i < 10; i++) await claimOrder(i % 2 ? a.id : b.id, o.id, String(i), `7.7.7.${i}`, NOW);
    expect(await claimOrder(a.id, o.id, "650", "7.7.7.99", NOW)).toEqual({ ok: false, error: "tooMany" }); // per-order bucket
    // one IP, many accounts: 20 tries in the window, whatever the accounts
    const ids: string[] = [];
    for (let k = 0; k < 5; k++) ids.push((await registerVerified(`ip${k}@x.co`, `1.2.${k}.1`)).id);
    let n = 0;
    for (const id of ids.slice(0, 4)) for (let i = 0; i < 5; i++) expect(await claimOrder(id, `MFF-20260101-${String(1000 + n++)}`, "1", "8.8.8.8", NOW)).toEqual({ ok: false, error: "claimFailed" });
    expect(await claimOrder(ids[4], "MFF-20260101-2000", "1", "8.8.8.8", NOW)).toEqual({ ok: false, error: "tooMany" });
    expect(await claimOrder(ids[4], "MFF-20260101-2000", "1", "8.8.4.4", NOW)).toEqual({ ok: false, error: "claimFailed" });
  });
  it("what My orders shows has no address, phone or notes", () => {
    const v = toAccountOrder({ ...orderOf({ notes: "gate code 1234" }), id: "MFF-20261222-0001", createdAt: NOW.toISOString(), customerId: "C1" } as Order);
    const json = JSON.stringify(v);
    expect(json).not.toContain("9812345678");
    expect(json).not.toContain("gate code");
    expect(json).not.toContain("Chauthe");
    expect(json).not.toContain("C1");
    expect(v.total).toBe(200);
  });
});

describe("hash helper", () => {
  it("sha256 slice", () => {
    expect(emailKey("a")).toBe(createHash("sha256").update("a").digest("hex").slice(0, 16));
  });
});
