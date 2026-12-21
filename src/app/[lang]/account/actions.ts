"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLang, localePath } from "@/i18n/paths";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { clientIp } from "@/lib/clientIp";
import {
  accountsAvailable,
  claimOrder,
  linkOrdersByEmail,
  logIn,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signUp,
  updateProfile,
  type AccountError,
} from "@/lib/customerAccount";
import { endCustomerSession, getCustomer, startCustomerSession } from "@/lib/customerSession";
import { mailConfigured } from "@/lib/mail";
import { safeNext } from "@/lib/safeNext";

/** `values`: the non-secret fields as typed, so a failed submit does not wipe them (React resets uncontrolled forms after an action). */
export type FormState = { error?: string; message?: string; values?: Record<string, string> } | undefined;

const text = (form: FormData, k: string) => String(form.get(k) ?? "");
const langOf = (form: FormData): Lang => {
  const l = text(form, "lang");
  return isLang(l) ? l : "en";
};
const ip = async () => clientIp({ headers: await headers() } as unknown as Request);
const KEEP = ["name", "email", "phone", "order", "total"] as const;
const keep = (form: FormData) => Object.fromEntries(KEEP.filter((k) => form.has(k)).map((k) => [k, text(form, k)]));
const err = (code: AccountError, lang: Lang, form?: FormData): FormState => ({
  error: t(`acct.err.${code}` as DictKey, lang),
  ...(form ? { values: keep(form) } : {}),
});

export async function signupAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  if (!(await accountsAvailable())) return err("unavailable", lang, form);
  const password = text(form, "password");
  if (password !== text(form, "confirm")) return err("mismatch", lang, form);
  const res = await signUp({ email: text(form, "email"), password, name: text(form, "name"), phone: text(form, "phone") }, await ip(), lang);
  if (!res.ok) return err(res.error, lang, form);
  await startCustomerSession(await cookies(), res.customer.id, res.customer.sv);
  redirect(safeNext(text(form, "next"), lang));
}

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  if (!(await accountsAvailable())) return err("unavailable", lang, form);
  const res = await logIn(text(form, "email"), text(form, "password"), await ip());
  if (!res.ok) return err(res.error, lang, form);
  await startCustomerSession(await cookies(), res.customer.id, res.customer.sv);
  // A customer who verified earlier but whose orders arrived later gets them linked at the next login.
  try {
    await linkOrdersByEmail(res.customer);
  } catch {
    /* history catches up at the next login */
  }
  redirect(safeNext(text(form, "next"), lang));
}

export async function logoutAction(form: FormData): Promise<void> {
  const lang = langOf(form);
  endCustomerSession(await cookies());
  redirect(localePath(lang, "/"));
}

export async function forgotAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  if (!mailConfigured()) return { error: t("acct.noMailService", lang) };
  const res = await requestPasswordReset(text(form, "email"), await ip(), lang);
  return res.ok ? { message: t("acct.forgotDone", lang) } : err(res.error, lang, form);
}

export async function resetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  const password = text(form, "password");
  if (password !== text(form, "confirm")) return err("mismatch", lang, form);
  const res = await resetPassword(text(form, "token"), password, await ip());
  if (!res.ok) return err(res.error, lang, form);
  redirect(`${localePath(lang, "/account/login")}?reset=1`);
}

export async function claimAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  const me = await getCustomer();
  if (!me) redirect(localePath(lang, "/account/login"));
  const res = await claimOrder(me.id, text(form, "order"), text(form, "total"), await ip());
  return res.ok ? { message: t("acct.claimDone", lang) } : err(res.error, lang, form);
}

export async function profileAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  const me = await getCustomer();
  if (!me) redirect(localePath(lang, "/account/login"));
  const res = await updateProfile(me.id, { name: text(form, "name"), phone: text(form, "phone") });
  return res.ok ? { message: t("acct.profileSaved", lang) } : err(res.error, lang, form);
}

export async function resendVerifyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const lang = langOf(form);
  const me = await getCustomer();
  if (!me) redirect(localePath(lang, "/account/login"));
  const res = await resendVerification(me.id, lang);
  return res.ok ? { message: t("acct.verifyResent", lang) } : err(res.error, lang, form);
}
