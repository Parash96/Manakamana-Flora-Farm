"use client";

import { useActionState } from "react";
import { login } from "../actions";
import { btnPrimary, errorText, input, label } from "./ui";

export function LoginForm({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="password" className={label}>Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={input} />
      </div>
      {!configured && <p role="alert" className={errorText}>Admin is not configured</p>}
      {state?.error && configured && <p role="alert" className={errorText}>{state.error}</p>}
      <button type="submit" disabled={pending || !configured} className={`${btnPrimary} w-full`}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
