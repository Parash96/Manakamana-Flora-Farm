"use client";

import { useActionState } from "react";
import Link from "next/link";
import { forgotPassword } from "../accountActions";
import { btnPrimary, errorText, input, label, okText } from "./ui";

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="identifier" className={label}>Username or email</label>
        <input id="identifier" name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required className={input} />
      </div>
      {state?.message && <p role="status" className={okText}>{state.message}</p>}
      {state?.error && <p role="alert" className={errorText}>{state.error}</p>}
      <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
      <Link href="/admin/login" className="flex min-h-11 items-center justify-center text-sm font-medium underline underline-offset-4">
        Back to sign in
      </Link>
    </form>
  );
}
