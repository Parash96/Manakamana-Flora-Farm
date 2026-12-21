import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { getStore } from "@/data/store";
import { CustomerStorageMissing, revOf } from "@/data/helpers";
import type { Customer, CustomerTokenPurpose, Order } from "@/data/types";
import { localePath } from "@/i18n/paths";
import { t, type Lang } from "@/i18n/t";
import { normalizeId } from "./adminCreds";
import { hashToken, resetLinkBase } from "./adminAccount";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./auth";
import { sendMail } from "./mail";
import { orderTotal } from "./orderTotal";
import { derivePayment } from "./paymentState";
import { normalizeNepalPhone } from "./phone";

export const MIN_PASSWORD_LENGTH = 8;
/** Longer inputs are refused before they reach scrypt. */
export const MAX_PASSWORD_LENGTH = 128;
export const VERIFY_TTL_MS = 24 * 3600_000;
export const RESET_TTL_MS = 3600_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const QUARTER_MS = 15 * 60_000;

export const SIGNUP_IP_LIMIT = 3; // per hour: signup reveals "already registered", so keep it tight
export const LOGIN_IP_LIMIT = 10;
export const LOGIN_EMAIL_LIMIT = 8;
export const FORGOT_IP_LIMIT = 5;
export const FORGOT_ACCOUNT_LIMIT = 3;
export const MAIL_DAY_LIMIT = 250; // Brevo's free plan is 300 a day
export const CLAIM_ACCOUNT_LIMIT = 5;
export const CLAIM_IP_LIMIT = 20;
export const CLAIM_ORDER_LIMIT = 10;

/** Codes the UI turns into dictionary text (`acct.err.<code>`). */
export type AccountError =
  | "email"
  | "name"
  | "phone"
  | "weak"
  | "long"
  | "mismatch"
  | "exists"
  | "wrong"
  | "tooMany"
  | "unavailable"
  | "tokenBad"
  | "claimFailed"
  | "unverified"
  | "noMail";

export type Fail = { ok: false; error: AccountError };
export type Out<T = object> = ({ ok: true } & T) | Fail;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalizeEmail = (s: string) => normalizeId(s ?? "");
export const isEmail = (s: string) => s.length <= 254 && EMAIL_RE.test(s);
/** Rate-limit buckets never carry an address: `rate_hits` is a plain table. */
export const emailKey = (email: string) => createHash("sha256").update(email).digest("hex").slice(0, 16);

export function passwordProblem(pw: string): "weak" | "long" | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return "weak";
  if (pw.length > MAX_PASSWORD_LENGTH) return "long";
  return null;
}

const newToken = () => randomBytes(32).toString("base64url");
const unavailable = (e: unknown): Fail => {
  console.error(e instanceof CustomerStorageMissing ? `customers: ${e.message}` : "customers: storage error");
  return { ok: false, error: "unavailable" };
};

/** Both the storage and a signing secret exist: otherwise the account pages say "unavailable". */
export async function accountsAvailable(): Promise<boolean> {
  const { customerSessionsEnabled } = await import("./customerSession");
  return customerSessionsEnabled();
}

// ---- mail ----
async function mailTo(customer: Customer, subject: string, text: string, now: Date): Promise<boolean> {
  // Global daily cap so nobody can burn the free quota.
  if (!(await getStore().hit("mail:day", MAIL_DAY_LIMIT, DAY_MS, now))) {
    console.error("customers: the daily email cap was reached; the email was not sent");
    return false;
  }
  const sent = await sendMail({ to: customer.email, subject, text });
  if (!sent.ok) console.error("customers: the email could not be sent");
  return sent.ok;
}

async function issueToken(customer: Customer, purpose: CustomerTokenPurpose, ttl: number, now: Date): Promise<string> {
  const store = getStore();
  if (purpose === "reset") await store.deleteCustomerTokens(customer.id, "reset"); // only the newest link works
  const token = newToken();
  await store.createCustomerToken({ hash: hashToken(token), customerId: customer.id, purpose, expiresAt: new Date(now.getTime() + ttl) });
  return token;
}

/** Sends the verify link (24 h, single use). Never throws. */
export async function sendVerification(customer: Customer, lang: Lang, now = new Date()): Promise<boolean> {
  try {
    const base = resetLinkBase();
    if (!base) {
      console.error("customers: SITE_URL is not set; the verification email was not sent");
      return false;
    }
    const token = await issueToken(customer, "verify", VERIFY_TTL_MS, now);
    const link = `${base}${localePath(lang, "/account/verify")}?token=${token}`;
    return await mailTo(customer, t("mail.verify.subject", lang), t("mail.verify.body", lang, { name: customer.name, link }), now);
  } catch (e) {
    unavailable(e);
    return false;
  }
}

/** Sends the reset link (1 h, single use) and drops the earlier ones. Never throws. */
export async function sendResetLink(customer: Customer, lang: Lang, now = new Date()): Promise<boolean> {
  try {
    const base = resetLinkBase();
    if (!base) {
      console.error("customers: SITE_URL is not set; the password reset email was not sent");
      return false;
    }
    const token = await issueToken(customer, "reset", RESET_TTL_MS, now);
    const link = `${base}${localePath(lang, "/account/reset")}?token=${token}`;
    return await mailTo(customer, t("mail.reset.subject", lang), t("mail.reset.body", lang, { name: customer.name, link }), now);
  } catch (e) {
    unavailable(e);
    return false;
  }
}

// ---- order linking ----
/**
 * Links every unlinked order whose email matches the account's. Only for a VERIFIED account (otherwise anyone
 * could register someone else's address and read their history). Orders already owned by an account are never moved.
 */
export async function linkOrdersByEmail(customer: Pick<Customer, "id" | "email" | "verified">): Promise<number> {
  if (!customer.verified) return 0;
  const store = getStore();
  let n = 0;
  for (const o of await store.listUnlinkedOrdersByEmail(customer.email)) {
    if (await store.linkOrder(o.id, customer.id)) n++;
  }
  return n;
}

/** Compare-and-set loop on the customer record. `change` returns the next record, or null to stop. */
export async function mutateCustomer(id: string, change: (cur: Customer) => Customer | null): Promise<Customer | null> {
  const store = getStore();
  for (let i = 0; i < 4; i++) {
    const cur = await store.getCustomerById(id);
    if (!cur) return null;
    const next = change(cur);
    if (!next) return cur;
    if (await store.updateCustomer(revOf(cur), next)) return { ...next, rev: revOf(cur) + 1 };
  }
  return null;
}

// ---- sign up / log in ----
export type SignUpInput = { email: string; password: string; name: string; phone?: string };

/**
 * Creates the account (unverified) and sends the verify link. 3 per hour per IP. An existing email is reported
 * as such: unavoidable while unverified accounts can log in; the tight limit is the mitigation.
 */
export async function signUp(input: SignUpInput, ip: string, lang: Lang, now = new Date()): Promise<Out<{ customer: Customer }>> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) return { ok: false, error: "email" };
  const name = (input.name ?? "").trim();
  if (name.length < 2 || name.length > 80) return { ok: false, error: "name" };
  const phoneRaw = (input.phone ?? "").trim();
  const phone = phoneRaw ? normalizeNepalPhone(phoneRaw) : "";
  if (phone === null) return { ok: false, error: "phone" };
  const problem = passwordProblem(input.password ?? "");
  if (problem) return { ok: false, error: problem };
  try {
    const store = getStore();
    if (!(await store.hit(`signup:ip:${ip}`, SIGNUP_IP_LIMIT, HOUR_MS, now))) return { ok: false, error: "tooMany" };
    if (await store.getCustomerByEmail(email)) return { ok: false, error: "exists" };
    const customer: Customer = {
      id: `C-${randomUUID()}`,
      email,
      name,
      phone,
      passwordHash: hashPassword(input.password), // the request's one scrypt
      verified: false,
      sv: 0,
      rev: 0,
      createdAt: now.toISOString(),
    };
    if (!(await store.createCustomer(customer))) return { ok: false, error: "exists" }; // lost a signup race
    await sendVerification(customer, lang, now);
    return { ok: true, customer };
  } catch (e) {
    return unavailable(e);
  }
}

/**
 * Unknown email, wrong password and a Google-only account all give the same error and cost one scrypt
 * (the dummy hash), so neither the answer nor its timing says which one it was.
 */
export async function logIn(emailIn: string, password: string, ip: string, now = new Date()): Promise<Out<{ customer: Customer }>> {
  const email = normalizeEmail(emailIn);
  const pw = (password ?? "").slice(0, MAX_PASSWORD_LENGTH + 1);
  try {
    const store = getStore();
    if (!(await store.hit(`login:c:ip:${ip}`, LOGIN_IP_LIMIT, QUARTER_MS, now))) return { ok: false, error: "tooMany" };
    if (!(await store.hit(`login:c:email:${emailKey(email)}`, LOGIN_EMAIL_LIMIT, QUARTER_MS, now))) return { ok: false, error: "tooMany" };
    const customer = isEmail(email) ? await store.getCustomerByEmail(email) : null;
    const hash = customer?.passwordHash ?? DUMMY_HASH;
    const ok = verifyPassword(pw.length > MAX_PASSWORD_LENGTH ? "" : pw, hash);
    if (!customer || !customer.passwordHash || !ok || pw.length > MAX_PASSWORD_LENGTH) return { ok: false, error: "wrong" };
    return { ok: true, customer };
  } catch (e) {
    return unavailable(e);
  }
}

// ---- verification ----
/** Verify link (GET is fine: the token is single use and only proves the inbox). Marks verified, links past orders. */
export async function verifyEmail(token: string, now = new Date()): Promise<Out<{ customer: Customer; linked: number }>> {
  try {
    if (!token) return { ok: false, error: "tokenBad" };
    const id = await getStore().consumeCustomerToken(hashToken(token), "verify", now);
    if (!id) return { ok: false, error: "tokenBad" };
    const customer = await mutateCustomer(id, (c) => (c.verified ? null : { ...c, verified: true }));
    if (!customer) return { ok: false, error: "tokenBad" };
    return { ok: true, customer, linked: await linkOrdersByEmail(customer) };
  } catch (e) {
    return unavailable(e);
  }
}

/** "Resend the verify link" for a signed-in, unverified customer. 3 per hour per account. */
export async function resendVerification(customerId: string, lang: Lang, now = new Date()): Promise<Out> {
  try {
    const store = getStore();
    const c = await store.getCustomerById(customerId);
    if (!c || c.verified) return { ok: true };
    if (!(await store.hit(`verify:acct:${emailKey(c.email)}`, 3, HOUR_MS, now))) return { ok: false, error: "tooMany" };
    return (await sendVerification(c, lang, now)) ? { ok: true } : { ok: false, error: "noMail" };
  } catch (e) {
    return unavailable(e);
  }
}

// ---- forgot / reset ----
/**
 * "Forgot password": the caller always shows the same neutral message. The per-account limit counts only mails
 * that are really about to be sent, so a stranger cannot burn a customer's allowance with unknown addresses.
 */
export async function requestPasswordReset(emailIn: string, ip: string, lang: Lang, now = new Date()): Promise<Out> {
  try {
    const store = getStore();
    if (!(await store.hit(`forgot:c:ip:${ip}`, FORGOT_IP_LIMIT, HOUR_MS, now))) return { ok: false, error: "tooMany" };
    const email = normalizeEmail(emailIn);
    if (!isEmail(email)) return { ok: true };
    const customer = await store.getCustomerByEmail(email);
    if (!customer) return { ok: true };
    if (!(await store.hit(`forgot:c:acct:${emailKey(email)}`, FORGOT_ACCOUNT_LIMIT, HOUR_MS, now))) return { ok: true };
    await sendResetLink(customer, lang, now);
  } catch (e) {
    unavailable(e);
  }
  return { ok: true };
}

/** True while the reset link is live. Does NOT consume it: mail scanners open links before the customer does. */
export async function isCustomerResetTokenValid(token: string, now = new Date()): Promise<boolean> {
  if (!token) return false;
  try {
    return await getStore().customerTokenValid(hashToken(token), "reset", now);
  } catch {
    return false;
  }
}

/**
 * Sets the new password from a reset link (single use). Bumps the session version (every old cookie dies),
 * marks the account verified (the inbox was proven), drops its other reset links and links its past orders.
 */
export async function resetPassword(token: string, password: string, ip: string, now = new Date()): Promise<Out<{ customer: Customer }>> {
  try {
    if (!(await getStore().hit(`reset:c:ip:${ip}`, 10, HOUR_MS, now))) return { ok: false, error: "tooMany" };
    const problem = passwordProblem(password ?? "");
    if (problem) return { ok: false, error: problem };
    const hash = hashPassword(password);
    const id = token ? await getStore().consumeCustomerToken(hashToken(token), "reset", now) : null;
    if (!id) return { ok: false, error: "tokenBad" };
    const customer = await mutateCustomer(id, (c) => ({ ...c, passwordHash: hash, sv: c.sv + 1, verified: true }));
    if (!customer) return { ok: false, error: "unavailable" };
    await getStore().deleteCustomerTokens(id, "reset");
    await linkOrdersByEmail(customer);
    return { ok: true, customer };
  } catch (e) {
    return unavailable(e);
  }
}

/** Admin: sends a reset link to this account. No per-IP limit (the admin is authenticated); still counts the daily mail cap. */
export async function adminSendReset(customerId: string, lang: Lang = "en", now = new Date()): Promise<boolean> {
  try {
    const c = await getStore().getCustomerById(customerId);
    return c ? await sendResetLink(c, lang, now) : false;
  } catch {
    return false;
  }
}

// ---- profile ----
export async function updateProfile(customerId: string, input: { name: string; phone?: string }): Promise<Out<{ customer: Customer }>> {
  const name = (input.name ?? "").trim();
  if (name.length < 2 || name.length > 80) return { ok: false, error: "name" };
  const raw = (input.phone ?? "").trim();
  const phone = raw ? normalizeNepalPhone(raw) : "";
  if (phone === null) return { ok: false, error: "phone" };
  try {
    const customer = await mutateCustomer(customerId, (c) => ({ ...c, name, phone }));
    return customer ? { ok: true, customer } : { ok: false, error: "unavailable" };
  } catch (e) {
    return unavailable(e);
  }
}

// ---- order history ----
/**
 * What "My orders" may show: OrderView-level facts only (number, date, items, totals, statuses). No address,
 * phone or notes, even to the owner, so a successful wrong claim leaks little.
 */
export interface AccountOrder {
  id: string;
  createdAt: string;
  status: Order["status"];
  payment: Order["payment"];
  paid: boolean;
  items: Array<{ name: string; optionLabel: string; qty: number; lineTotal: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

export function toAccountOrder(o: Order): AccountOrder {
  return {
    id: o.id,
    createdAt: o.createdAt,
    status: o.status,
    payment: o.payment,
    paid: derivePayment(o).state === "paid",
    items: o.items.map((i) => ({ name: i.name, optionLabel: i.optionLabel, qty: i.qty, lineTotal: i.lineTotal })),
    subtotal: o.subtotal,
    deliveryFee: o.deliveryQuote?.fee ?? 0,
    total: orderTotal(o),
  };
}

export async function accountOrders(customerId: string): Promise<AccountOrder[]> {
  return (await getStore().listOrdersForCustomer(customerId)).map(toAccountOrder);
}

/** Digits (and thousands commas) only; anything else is not a total. */
export function parseTotal(raw: string): number | null {
  const s = (raw ?? "").trim().replace(/^(?:NPR|Rs\.?)\s*/i, "").replace(/,/g, "");
  if (!/^\d{1,9}$/.test(s)) return null;
  return Number(s);
}

/**
 * Claim a past guest order: order number + its exact total. Counted before anything is checked: 5 tries per
 * 15 min per account, plus a per-IP and a per-order limit (one IP can create several accounts). Unknown order,
 * wrong total and an order that belongs to someone else all give the SAME error. Unverified accounts cannot claim at all.
 */
export async function claimOrder(customerId: string, orderNumber: string, totalRaw: string, ip: string, now = new Date()): Promise<Out<{ orderId: string }>> {
  try {
    const store = getStore();
    // Order numbers are sequential: only an account that proved its inbox may guess-claim. Checked first, so a refusal writes nothing.
    const me = await store.getCustomerById(customerId);
    if (!me?.verified) return { ok: false, error: "unverified" };
    const orderId = (orderNumber ?? "").trim().toUpperCase();
    if (!(await store.hit(`claim:acct:${customerId}`, CLAIM_ACCOUNT_LIMIT, QUARTER_MS, now))) return { ok: false, error: "tooMany" };
    if (!(await store.hit(`claim:ip:${ip}`, CLAIM_IP_LIMIT, QUARTER_MS, now))) return { ok: false, error: "tooMany" };
    if (!(await store.hit(`claim:order:${emailKey(orderId)}`, CLAIM_ORDER_LIMIT, QUARTER_MS, now))) return { ok: false, error: "tooMany" };
    const total = parseTotal(totalRaw);
    const order = total === null || !/^MFF-\d{8}-\d{4,}$/.test(orderId) ? null : await store.getOrder(orderId);
    if (!order || total === null || orderTotal(order) !== total) return { ok: false, error: "claimFailed" };
    if (!(await store.linkOrder(order.id, customerId))) return { ok: false, error: "claimFailed" };
    return { ok: true, orderId: order.id };
  } catch (e) {
    return unavailable(e);
  }
}
