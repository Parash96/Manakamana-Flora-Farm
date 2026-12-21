"use client";

import Link from "next/link";
import { useActionState } from "react";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import {
  claimAction,
  forgotAction,
  loginAction,
  profileAction,
  resendVerifyAction,
  resetAction,
  signupAction,
  type FormState,
} from "@/app/[lang]/account/actions";
import { AccField, Notice, accButton, accInput, accLink } from "./ui";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

function useForm(action: Action) {
  return useActionState(action, undefined as FormState);
}

function Status({ state }: { state: FormState }) {
  if (state?.error) return <Notice kind="error">{state.error}</Notice>;
  if (state?.message) return <Notice kind="ok">{state.message}</Notice>;
  return null;
}

export function GoogleButton({ lang, next }: { lang: Lang; next?: string }) {
  const q = new URLSearchParams({ lang, ...(next ? { next } : {}) });
  return (
    // A plain link, not next/link: it must hit the route handler, not the client router.
    <a href={`/api/auth/google/start?${q}`} className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-cream/30 px-6 font-medium text-cream transition-colors duration-200 hover:bg-cream/10 active:scale-[0.98]">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
        <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.600 2.600 10.800l7.9-6.1z" />
        <path fill="#34A853" d="M24 48c6.500 0 11.9-2.1 15.900-5.800l-7.500-5.800c-2.1 1.4-4.800 2.300-8.400 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.900 6.100C6.500 42.600 14.600 48 24 48z" />
      </svg>
      {t("acct.google", lang)}
    </a>
  );
}

export function LoginForm({ lang, next }: { lang: Lang; next?: string }) {
  const [state, action, pending] = useForm(loginAction);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <AccField id="email" label={t("acct.email", lang)}>
        <input id="email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required defaultValue={state?.values?.email} className={accInput} />
      </AccField>
      <AccField id="password" label={t("acct.password", lang)}>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={accInput} />
      </AccField>
      <Status state={state} />
      <button type="submit" disabled={pending} className={accButton}>
        {pending ? t("acct.loggingIn", lang) : t("acct.login", lang)}
      </button>
      <p className="text-center text-sm">
        <Link href={localePath(lang, "/account/forgot")} className={accLink}>
          {t("acct.forgotLink", lang)}
        </Link>
      </p>
    </form>
  );
}

export function SignupForm({ lang, next }: { lang: Lang; next?: string }) {
  const [state, action, pending] = useForm(signupAction);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <AccField id="name" label={t("acct.name", lang)}>
        <input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} defaultValue={state?.values?.name} className={accInput} />
      </AccField>
      <AccField id="email" label={t("acct.email", lang)}>
        <input id="email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required defaultValue={state?.values?.email} className={accInput} />
      </AccField>
      <AccField id="phone" label={t("acct.phone", lang)}>
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={state?.values?.phone} className={accInput} />
      </AccField>
      <AccField id="password" label={t("acct.password", lang)} hint={t("acct.passwordHint", lang)}>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className={accInput} />
      </AccField>
      <AccField id="confirm" label={t("acct.confirm", lang)}>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className={accInput} />
      </AccField>
      <Status state={state} />
      <button type="submit" disabled={pending} className={accButton}>
        {pending ? t("acct.signingUp", lang) : t("acct.signup", lang)}
      </button>
    </form>
  );
}

export function ForgotForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useForm(forgotAction);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      <AccField id="email" label={t("acct.email", lang)}>
        <input id="email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required defaultValue={state?.values?.email} className={accInput} />
      </AccField>
      <Status state={state} />
      <button type="submit" disabled={pending} className={accButton}>
        {pending ? t("acct.forgotSending", lang) : t("acct.forgotSend", lang)}
      </button>
    </form>
  );
}

export function ResetForm({ lang, token }: { lang: Lang; token: string }) {
  const [state, action, pending] = useForm(resetAction);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="token" value={token} />
      <AccField id="password" label={t("acct.newPassword", lang)} hint={t("acct.passwordHint", lang)}>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className={accInput} />
      </AccField>
      <AccField id="confirm" label={t("acct.confirm", lang)}>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className={accInput} />
      </AccField>
      <Status state={state} />
      <button type="submit" disabled={pending} className={accButton}>
        {pending ? t("acct.resetSaving", lang) : t("acct.resetSave", lang)}
      </button>
    </form>
  );
}

export function ClaimForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useForm(claimAction);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <AccField id="order" label={t("acct.claimNumber", lang)}>
        <input id="order" name="order" placeholder="MFF-20260101-0001" autoCapitalize="characters" spellCheck={false} required defaultValue={state?.values?.order} className={accInput} />
      </AccField>
      <AccField id="total" label={t("acct.claimTotal", lang)}>
        <input id="total" name="total" inputMode="numeric" autoComplete="off" required defaultValue={state?.values?.total} className={accInput} />
      </AccField>
      <Status state={state} />
      <button type="submit" disabled={pending} className={accButton}>
        {t("acct.claimSubmit", lang)}
      </button>
    </form>
  );
}

export function ProfileForm({ lang, name, phone }: { lang: Lang; name: string; phone: string }) {
  const [state, action, pending] = useForm(profileAction);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <AccField id="p-name" label={t("acct.name", lang)}>
        <input id="p-name" name="name" defaultValue={state?.values?.name ?? name} autoComplete="name" required minLength={2} maxLength={80} className={accInput} />
      </AccField>
      <AccField id="p-phone" label={t("acct.phone", lang)}>
        <input id="p-phone" name="phone" type="tel" inputMode="tel" defaultValue={state?.values?.phone ?? phone} autoComplete="tel" className={accInput} />
      </AccField>
      <Status state={state} />
      <button type="submit" disabled={pending} className={accButton}>
        {t("acct.profileSave", lang)}
      </button>
    </form>
  );
}

export function ResendVerify({ lang, email }: { lang: Lang; email: string }) {
  const [state, action, pending] = useForm(resendVerifyAction);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="lang" value={lang} />
      <Notice kind="ok">{t("acct.verifyNotice", lang, { email })}</Notice>
      <Status state={state} />
      <button type="submit" disabled={pending} className="text-sm underline underline-offset-4 text-leaf hover:text-cream">
        {t("acct.verifyResend", lang)}
      </button>
    </form>
  );
}
