"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login } from "../actions";
import { btnPrimary, errorText, input, label, okText } from "./ui";

export function LoginForm({ configured, passwordWasReset = false }: { configured: boolean; passwordWasReset?: boolean }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4">
      {passwordWasReset && <p role="status" className={okText}>Password changed. Sign in with the new one.</p>}
      <div>
        <label htmlFor="username" className={label}>Username</label>
        <input id="username" name="username" defaultValue={state?.username} autoComplete="username" autoCapitalize="none" spellCheck={false} required className={input} />
      </div>
      <div>
        <label htmlFor="password" className={label}>Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={input} />
      </div>
      {!configured && <p role="alert" className={errorText}>Admin is not configured</p>}
      {state?.error && configured && <p role="alert" className={errorText}>{state.error}</p>}
      <button type="submit" disabled={pending || !configured} className={`${btnPrimary} w-full`}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <Link href="/admin/forgot" className="flex min-h-11 items-center justify-center text-sm font-medium underline underline-offset-4">
        Forgot password?
      </Link>
    </form>
  );
}
