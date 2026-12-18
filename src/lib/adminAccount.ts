import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getStore } from "@/data/store";
import { AdminStorageMissing, revOf } from "@/data/helpers";
import type { AdminCredentials } from "@/data/types";
import { loadEffectiveCreds, normalizeId, type EffectiveCreds } from "./adminCreds";
import { hashPassword, verifyPassword } from "./auth";
import { sendMail } from "./mail";

export const MIN_PASSWORD_LENGTH = 12;
export const RESET_TTL_MS = 30 * 60 * 1000;
const HOUR_MS = 3_600_000;
const FORGOT_LIMIT = 3;
const RESET_LIMIT = 5;
const ACCOUNT_LIMIT = 5;
const ACCOUNT_WINDOW_MS = 15 * 60 * 1000;

const USERNAME_RE = /^[A-Za-z0-9._-]{3,40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The stored record, creating it from the env bootstrap first if needed (insert-if-absent, never overwrites). */
async function materialize(eff: EffectiveCreds): Promise<AdminCredentials | null> {
  const store = getStore();
  if (eff.source === "env") await store.createAdminCredentials(eff.creds);
  return store.getAdminCredentials();
}

export const STORAGE_MISSING = new AdminStorageMissing().message;

export type Result = { ok: true } | { ok: false; error: string };

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function passwordProblem(pw: string): string | null {
  return pw.length >= MIN_PASSWORD_LENGTH ? null : `Use at least ${MIN_PASSWORD_LENGTH} characters for the password`;
}

/** The reset link is built from SITE_URL only, never from the request (host-header poisoning). */
export function resetLinkBase(): string | null {
  const base = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (base) return base;
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return null;
  return `http://localhost:${process.env.PORT || 3000}`;
}

/**
 * "Forgot password". Whatever the input, the caller shows the same neutral message; the only visible
 * failure is the per-IP limit. The per-account limit counts only mails that are really about to be sent,
 * so a stranger cannot burn the owner's quota with unknown names.
 */
export async function requestPasswordReset(identifier: string, ip: string, now = new Date()): Promise<Result> {
  const store = getStore();
  try {
    if (!(await store.hit(`forgot:ip:${ip}`, FORGOT_LIMIT, HOUR_MS, now))) {
      return { ok: false, error: "Too many requests. Try again in an hour." };
    }
    const id = normalizeId(identifier ?? "");
    const eff = await loadEffectiveCreds();
    if (!id || !eff) return { ok: true };
    const { creds } = eff;
    if (id !== normalizeId(creds.username) && id !== normalizeId(creds.email)) return { ok: true };
    if (!creds.email) {
      console.warn("auth: password reset requested but no admin email is set (ADMIN_EMAIL or Settings > Account)");
      return { ok: true };
    }
    const base = resetLinkBase();
    if (!base) {
      console.error("auth: SITE_URL is not set; the password reset email was not sent");
      return { ok: true };
    }
    if (!(await store.hit(`forgot:acct`, FORGOT_LIMIT, HOUR_MS, now))) return { ok: true };

    const token = randomBytes(32).toString("base64url");
    // Compare-and-set on the record's write counter: if a reset or password change lands between our
    // read and write, we re-read and retry instead of writing the old password/sv back.
    let stored = false;
    for (let attempt = 0; attempt < 3 && !stored; attempt++) {
      const cur = await materialize(eff);
      if (!cur) break;
      stored = await store.updateAdminCredentials(revOf(cur), {
        ...cur,
        resetTokenHash: hashToken(token),
        resetExpiresAt: new Date(now.getTime() + RESET_TTL_MS).toISOString(),
      });
    }
    if (!stored) {
      console.error("auth: could not store the password reset token");
      return { ok: true };
    }
    const sent = await sendMail({
      to: creds.email,
      subject: "Reset your admin password",
      text:
        `Someone asked to reset the admin password for ${creds.username}.\n\n` +
        `Open this link within 30 minutes to choose a new password:\n${base}/admin/reset?token=${token}\n\n` +
        `The link works once. If you did not ask for this, ignore this email; nothing changes.`,
    });
    if (!sent.ok) console.error("auth: the password reset email could not be sent");
  } catch (e) {
    console.error(e instanceof AdminStorageMissing ? `auth: ${STORAGE_MISSING}` : "auth: password reset request failed");
  }
  return { ok: true };
}

/** True while the token matches the pending one and has not expired (used to pick the page to show). */
export async function isResetTokenValid(token: string, now = new Date()): Promise<boolean> {
  if (!token) return false;
  try {
    const c = await getStore().getAdminCredentials();
    if (!c?.resetTokenHash || !c.resetExpiresAt) return false;
    return c.resetTokenHash === hashToken(token) && new Date(c.resetExpiresAt).getTime() > now.getTime();
  } catch {
    return false;
  }
}

/** Sets a new password from a reset link: single use, bumps the session version (old cookies die). */
export async function resetPassword(token: string, password: string, ip: string, now = new Date()): Promise<Result> {
  try {
    if (!(await getStore().hit(`reset:ip:${ip}`, RESET_LIMIT, HOUR_MS, now))) {
      return { ok: false, error: "Too many attempts. Try again in an hour." };
    }
    const problem = passwordProblem(password ?? "");
    if (problem) return { ok: false, error: problem };
    const ok = token ? await getStore().consumeResetToken(hashToken(token), hashPassword(password), now) : false;
    return ok ? { ok: true } : { ok: false, error: "This reset link is invalid or has expired. Ask for a new one." };
  } catch {
    return { ok: false, error: "Could not save the new password. Try again." };
  }
}

export type AccountChange = { currentPassword: string; username: string; email: string; newPassword?: string };

/** Settings > Account. Needs the current password. Returns the new session version when it changed. */
export async function changeAccount(
  input: AccountChange,
  ip: string,
  now = new Date(),
): Promise<{ ok: true; sv: number; passwordChanged: boolean } | { ok: false; error: string }> {
  const store = getStore();
  try {
    if (!(await store.hit(`account:ip:${ip}`, ACCOUNT_LIMIT, ACCOUNT_WINDOW_MS, now))) {
      return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
    }
    const username = input.username.trim();
    const email = input.email.trim();
    if (!USERNAME_RE.test(username)) return { ok: false, error: "Username: 3 to 40 letters, numbers, dots, dashes or underscores" };
    if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address" };
    const newPassword = input.newPassword ?? "";
    if (newPassword) {
      const problem = passwordProblem(newPassword);
      if (problem) return { ok: false, error: problem };
    }
    const eff = await loadEffectiveCreds();
    if (!eff || !verifyPassword(input.currentPassword ?? "", eff.creds.passwordHash)) {
      return { ok: false, error: "Current password is wrong" };
    }
    const cur = await materialize(eff);
    if (!cur) return { ok: false, error: "Could not read the account. Try again." };
    // The password was checked against `eff`; if it differs from the stored one (changed meanwhile), refuse.
    if (cur.passwordHash !== eff.creds.passwordHash) return { ok: false, error: "The account changed while you were editing. Reload and try again." };
    const passwordChanged = !!newPassword;
    // any pending reset link dies with an account change (it is simply not carried over)
    const { resetTokenHash: _h, resetExpiresAt: _e, ...rest } = cur;
    const next: AdminCredentials = {
      ...rest,
      username,
      email,
      passwordHash: passwordChanged ? hashPassword(newPassword) : cur.passwordHash,
      sv: cur.sv + (passwordChanged ? 1 : 0),
    };
    if (!(await store.updateAdminCredentials(revOf(cur), next))) {
      return { ok: false, error: "The account changed while you were saving. Reload and try again." };
    }
    return { ok: true, sv: next.sv, passwordChanged };
  } catch (e) {
    if (e instanceof AdminStorageMissing) return { ok: false, error: STORAGE_MISSING };
    return { ok: false, error: "Could not save the account. Try again." };
  }
}
