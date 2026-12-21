// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { getStore } from "@/data/store";
import type { Order } from "@/data/types";
import { setupStore } from "./api.helpers";
import { finishGoogle, googleEnabled, signInWithGoogle, startGoogle } from "@/lib/googleAuth";
import { readOAuthState } from "@/lib/customerSession";
import { logIn } from "@/lib/customerAccount";
import { hashPassword } from "@/lib/auth";
import { GET as startRoute } from "@/app/api/auth/google/start/route";
import { GET as callbackRoute } from "@/app/api/auth/google/callback/route";

const NOW = new Date("2026-12-22T10:00:00Z");
let ctx: Awaited<ReturnType<typeof setupStore>>;
let keys: { privateKey: CryptoKey; jwks: JWTVerifyGetKey };
let other: { privateKey: CryptoKey };

beforeEach(async () => {
  ctx = await setupStore();
  process.env.SESSION_SECRET = "s".repeat(40);
  process.env.SITE_URL = "https://shop.example";
  process.env.GOOGLE_CLIENT_ID = "client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "client-secret";
  const kp = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  keys = { privateKey: kp.privateKey as CryptoKey, jwks: createLocalJWKSet({ keys: [jwk] }) };
  other = { privateKey: (await generateKeyPair("RS256")).privateKey as CryptoKey };
});
afterEach(async () => {
  for (const k of ["SESSION_SECRET", "SITE_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) delete process.env[k];
  await ctx.cleanup();
});

const idToken = (claims: Record<string, unknown>, opts: { key?: CryptoKey; iss?: string; aud?: string } = {}) =>
  new SignJWT({ email_verified: true, ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(opts.iss ?? "https://accounts.google.com")
    .setAudience(opts.aud ?? process.env.GOOGLE_CLIENT_ID!)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(opts.key ?? keys.privateKey);

/** Runs start, returns what the browser would hold. */
async function begin(next = "/checkout", lang: "en" | "ne" = "en") {
  const s = await startGoogle({ next, lang });
  const state = (await readOAuthState(s!.cookie))!;
  return { s: s!, state, url: new URL(s!.url) };
}
const tokenFetch = (token: string, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ id_token: token }), { status })) as unknown as typeof fetch;

describe("start", () => {
  it("builds the Google URL with state, nonce, S256 PKCE and the registered redirect URI", async () => {
    const { url, state } = await begin();
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const q = url.searchParams;
    expect(q.get("response_type")).toBe("code");
    expect(q.get("scope")).toBe("openid email profile");
    expect(q.get("prompt")).toBe("select_account");
    expect(q.get("client_id")).toBe(process.env.GOOGLE_CLIENT_ID);
    expect(q.get("redirect_uri")).toBe("https://shop.example/api/auth/google/callback");
    expect(q.get("state")).toBe(state.state);
    expect(q.get("nonce")).toBe(state.nonce);
    expect(q.get("code_challenge_method")).toBe("S256");
    expect(q.get("code_challenge")).toBe(createHash("sha256").update(state.verifier).digest("base64url"));
    for (const v of [state.state, state.nonce, state.verifier]) expect(v.length).toBeGreaterThanOrEqual(43);
    expect(new Set([state.state, state.nonce, state.verifier]).size).toBe(3);
  });
  it("sanitises next and is off unless both credentials are set", async () => {
    expect((await begin("//evil.com")).state.next).toBe("/account");
    expect((await begin("/ne/checkout", "ne")).state).toMatchObject({ next: "/ne/checkout", lang: "ne" });
    expect(googleEnabled()).toBe(true);
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(googleEnabled()).toBe(false);
    expect(await startGoogle({ lang: "en" })).toBeNull();
  });
  it("the route sets a short-lived httpOnly Lax cookie scoped to /api/auth/google and redirects to Google", async () => {
    const res = await startRoute(new Request("https://shop.example/api/auth/google/start?next=/checkout&lang=en"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/^https:\/\/accounts\.google\.com\//);
    const c = res.headers.get("set-cookie")!;
    expect(c).toMatch(/mff_oauth=/);
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=lax/i);
    expect(c).toMatch(/Path=\/api\/auth\/google/);
    expect(c).toMatch(/Max-Age=600/);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
  it("the route falls back to the login page with an error when Google is off", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    const res = await startRoute(new Request("https://shop.example/api/auth/google/start?lang=ne"));
    expect(res.headers.get("location")).toBe("https://shop.example/ne/account/login?error=google");
  });
});

describe("callback checks", () => {
  const profile = { sub: "g-1", email: "Sita@Example.com", name: "Sita G" };
  async function run(over: { state?: string; code?: string | null; token?: string; fetch?: typeof fetch; cookie?: string } = {}) {
    const b = await begin();
    const token = over.token ?? (await idToken({ ...profile, nonce: b.state.nonce }));
    const f = over.fetch ?? tokenFetch(token);
    const res = await finishGoogle(
      { code: over.code === undefined ? "auth-code" : over.code, state: over.state ?? b.state.state, cookie: over.cookie ?? b.s.cookie },
      { fetch: f, jwks: keys.jwks, now: NOW },
    );
    return { res, f, b };
  }
  it("signs in with a valid code and ID token, exchanging with the PKCE verifier", async () => {
    const { res, f, b } = await run();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res).toMatchObject({ next: "/checkout", lang: "en", customer: { email: "sita@example.com", verified: true, googleSub: "g-1" } });
    const [url, init] = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(String(init.body));
    expect(Object.fromEntries(body)).toEqual({
      code: "auth-code",
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: "client-secret",
      redirect_uri: "https://shop.example/api/auth/google/callback",
      grant_type: "authorization_code",
      code_verifier: b.state.verifier,
    });
  });
  it.each([
    ["a wrong state", { state: "nope" }],
    ["a missing state", { state: "" }],
    ["a missing code", { code: null }],
    ["a missing / forged state cookie", { cookie: "garbage" }],
  ])("fails on %s", async (_n, over) => {
    expect((await run(over)).res.ok).toBe(false);
  });
  it("fails when the token endpoint answers non-2xx or has no id_token or throws", async () => {
    expect((await run({ fetch: tokenFetch("x", 400) })).res.ok).toBe(false);
    expect((await run({ fetch: vi.fn(async () => new Response("{}", { status: 200 })) as unknown as typeof fetch })).res.ok).toBe(false);
    expect((await run({ fetch: vi.fn(async () => { throw new Error("net"); }) as unknown as typeof fetch })).res.ok).toBe(false);
  });
  it("fails on a wrong nonce, audience, issuer, signature, or an unverified email", async () => {
    const b = await begin();
    const mk = (c: Record<string, unknown>, o: Parameters<typeof idToken>[1] = {}) => idToken({ ...profile, nonce: b.state.nonce, ...c }, o);
    const cases = [
      await mk({ nonce: "other" }),
      await mk({}, { aud: "someone-else" }),
      await mk({}, { iss: "https://evil.example" }),
      await mk({}, { key: other.privateKey }),
      await mk({ email_verified: false }),
      await mk({ email_verified: "true" }),
      await mk({ email: undefined }),
    ];
    for (const token of cases) {
      const r = await finishGoogle({ code: "c", state: b.state.state, cookie: b.s.cookie }, { fetch: tokenFetch(token), jwks: keys.jwks, now: NOW });
      expect(r.ok).toBe(false);
    }
    expect(await getStore().getCustomerByEmail("sita@example.com")).toBeNull(); // nothing was created
  });
  it("accepts the bare 'accounts.google.com' issuer too", async () => {
    const b = await begin();
    const token = await idToken({ ...profile, nonce: b.state.nonce }, { iss: "accounts.google.com" });
    expect((await finishGoogle({ code: "c", state: b.state.state, cookie: b.s.cookie }, { fetch: tokenFetch(token), jwks: keys.jwks, now: NOW })).ok).toBe(true);
  });
});

describe("callback route", () => {
  it("any failure redirects to the login page with a generic error, never a 500, and clears the state cookie", async () => {
    const res = await callbackRoute(new Request("https://shop.example/api/auth/google/callback?code=x&state=y", { headers: { cookie: "mff_oauth=junk" } }));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://shop.example/account/login?error=google");
    expect(res.headers.get("set-cookie")).toMatch(/mff_oauth=;/);
    const denied = await callbackRoute(new Request("https://shop.example/api/auth/google/callback?error=access_denied"));
    expect(denied.headers.get("location")).toContain("error=google");
  });
});

describe("account linking", () => {
  const p = { sub: "g-9", email: "Link@Example.com", name: "Lee" };
  const order = (email: string, extra: Partial<Order> = {}): Omit<Order, "id" | "createdAt"> => ({
    name: "L", phone: "9812345678", email, address: "x", area: "Pokhara", deliveryDate: "2027-01-01", payment: "Cash on Delivery",
    items: [], subtotal: 100, delivery: "by-distance", status: "new", telegramSent: true, lang: "en", ...extra,
  });

  it("a brand-new Google user is verified, has no password, and gets past orders linked", async () => {
    const past = await getStore().createOrder(order("link@example.com"), NOW);
    const c = (await signInWithGoogle(p, NOW))!;
    expect(c).toMatchObject({ email: "link@example.com", verified: true, googleSub: "g-9", name: "Lee" });
    expect(c.passwordHash).toBeUndefined();
    expect((await getStore().getOrder(past.id))!.customerId).toBe(c.id);
    expect((await signInWithGoogle(p, NOW))!.id).toBe(c.id); // next time: found by google_sub
  });
  it("a verified password account just gains the Google id and keeps its password", async () => {
    const store = getStore();
    await store.createCustomer({ id: "C1", email: "link@example.com", name: "L", phone: "", passwordHash: hashPassword("keep this pw"), verified: true, sv: 3, createdAt: NOW.toISOString() });
    const c = (await signInWithGoogle(p, NOW))!;
    expect(c).toMatchObject({ id: "C1", googleSub: "g-9", verified: true, sv: 3 });
    expect(c.passwordHash).toBeDefined();
    expect((await logIn("link@example.com", "keep this pw", "1.1.1.1", NOW)).ok).toBe(true);
  });
  it("an UNVERIFIED password account (possibly an attacker's) loses its password and its sessions before Google is linked", async () => {
    const store = getStore();
    await store.createCustomer({ id: "C2", email: "link@example.com", name: "Attacker", phone: "", passwordHash: hashPassword("attacker pw1"), verified: false, sv: 0, createdAt: NOW.toISOString() });
    const c = (await signInWithGoogle(p, NOW))!;
    expect(c.id).toBe("C2");
    expect(c.passwordHash).toBeUndefined();
    expect(c.sv).toBe(1); // the attacker's cookie (sv 0) is dead
    expect(c).toMatchObject({ verified: true, googleSub: "g-9" });
    expect((await logIn("link@example.com", "attacker pw1", "1.1.1.1", NOW)).ok).toBe(false);
    expect((await store.getCustomerById("C2"))!.passwordHash).toBeUndefined();
  });
  it("an address already tied to a different Google account is refused", async () => {
    await getStore().createCustomer({ id: "C3", email: "link@example.com", name: "L", phone: "", googleSub: "g-other", verified: true, sv: 0, createdAt: NOW.toISOString() });
    expect(await signInWithGoogle(p, NOW)).toBeNull();
  });
  it("never moves an order that already belongs to another account", async () => {
    const taken = await getStore().createOrder(order("link@example.com", { customerId: "C-elsewhere" }), NOW);
    await signInWithGoogle(p, NOW);
    expect((await getStore().getOrder(taken.id))!.customerId).toBe("C-elsewhere");
  });
});
