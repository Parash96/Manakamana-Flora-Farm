import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { getStore } from "@/data/store";
import type { Customer } from "@/data/types";
import type { Lang } from "@/i18n/t";
import { resetLinkBase } from "./adminAccount";
import { linkOrdersByEmail, mutateCustomer, normalizeEmail } from "./customerAccount";
import { customerSessionsEnabled, readOAuthState, signOAuthState } from "./customerSession";
import { safeNext } from "./safeNext";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/** Module scope: the key set is cached for the life of the isolate, so verifying costs ~1 ms after the first call. */
let remoteJwks: JWTVerifyGetKey | null = null;
const defaultJwks = (): JWTVerifyGetKey => (remoteJwks ??= createRemoteJWKSet(new URL(CERTS_URL)));

const b64url = (b: Buffer) => b.toString("base64url");

/** Google is offered only when both credentials, a signing secret and SITE_URL (for the registered redirect URI) exist. */
export function googleEnabled(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && customerSessionsEnabled() && resetLinkBase());
}

const redirectUri = () => `${resetLinkBase()}/api/auth/google/callback`;

/** Step 1: the Google URL to send the browser to, and the signed cookie that remembers state, nonce, PKCE verifier, next and lang. */
export async function startGoogle(input: { next?: string; lang: Lang }): Promise<{ url: string; cookie: string } | null> {
  if (!googleEnabled()) return null;
  const state = b64url(randomBytes(32));
  const nonce = b64url(randomBytes(32));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const next = safeNext(input.next, input.lang);
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie: await signOAuthState({ state, nonce, verifier, next, lang: input.lang }) };
}

export type GoogleProfile = { sub: string; email: string; name: string };

/**
 * Finds or creates the account for a verified Google identity.
 * - found by google_sub: that account.
 * - found by email, UNVERIFIED password account: whoever registered it may be an attacker, so its password is
 *   cleared and its sessions killed (sv bump) before it becomes verified and gets the Google id.
 * - found by email, verified: just gains the Google id.
 * - new: verified, no password ("forgot password" can add one later).
 * Then past orders with that email are linked (the address is verified).
 */
export async function signInWithGoogle(p: GoogleProfile, now = new Date()): Promise<Customer | null> {
  const store = getStore();
  const email = normalizeEmail(p.email);
  let customer = await store.getCustomerByGoogleSub(p.sub);
  if (!customer) {
    const existing = await store.getCustomerByEmail(email);
    if (existing) {
      if (existing.googleSub && existing.googleSub !== p.sub) return null; // a different Google account for this address
      customer = await mutateCustomer(existing.id, (c) =>
        c.verified
          ? { ...c, googleSub: p.sub }
          : (() => {
              const { passwordHash: _drop, ...rest } = c;
              void _drop;
              return { ...rest, verified: true, sv: c.sv + 1, googleSub: p.sub };
            })(),
      );
    } else {
      const fresh: Customer = {
        id: `C-${randomUUID()}`,
        email,
        name: (p.name || email.split("@")[0]).slice(0, 80),
        phone: "",
        googleSub: p.sub,
        verified: true,
        sv: 0,
        rev: 0,
        createdAt: now.toISOString(),
      };
      if (await store.createCustomer(fresh)) customer = fresh;
      else customer = await store.getCustomerByEmail(email); // lost a race: treat as existing next time
      if (customer && customer.googleSub !== p.sub) return null;
    }
  }
  if (!customer) return null;
  await linkOrdersByEmail(customer);
  return customer;
}

export type GoogleResult =
  | { ok: true; customer: Customer; next: string; lang: Lang }
  | { ok: false; lang: Lang };

type Deps = { fetch?: typeof fetch; jwks?: JWTVerifyGetKey; now?: Date };

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Step 2 (callback). Checks state (constant time), swaps the code for tokens (with the PKCE verifier), verifies the
 * ID token (signature via Google's JWKS, issuer, audience, nonce, email_verified). Every failure is `{ ok: false }`:
 * the route turns it into a redirect with a generic message; nothing here throws.
 */
export async function finishGoogle(
  params: { code: string | null; state: string | null; cookie: string | undefined },
  deps: Deps = {},
): Promise<GoogleResult> {
  const saved = await readOAuthState(params.cookie);
  const lang: Lang = saved?.lang ?? "en";
  try {
    if (!saved || !googleEnabled() || !params.code || !params.state || !same(params.state, saved.state)) return { ok: false, lang };
    const res = await (deps.fetch ?? fetch)(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        code: params.code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri(),
        grant_type: "authorization_code",
        code_verifier: saved.verifier,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, lang };
    const idToken = ((await res.json()) as { id_token?: unknown }).id_token;
    if (typeof idToken !== "string") return { ok: false, lang };
    const { payload } = await jwtVerify(idToken, deps.jwks ?? defaultJwks(), {
      issuer: ISSUERS,
      audience: process.env.GOOGLE_CLIENT_ID!,
      algorithms: ["RS256"],
    });
    if (typeof payload.nonce !== "string" || !same(payload.nonce, saved.nonce)) return { ok: false, lang };
    if (payload.email_verified !== true || typeof payload.email !== "string" || typeof payload.sub !== "string" || !payload.sub) return { ok: false, lang };
    const customer = await signInWithGoogle(
      { sub: payload.sub, email: payload.email, name: typeof payload.name === "string" ? payload.name : "" },
      deps.now,
    );
    if (!customer) return { ok: false, lang };
    return { ok: true, customer, next: saved.next, lang };
  } catch {
    return { ok: false, lang };
  }
}
