"use client";

import { useActionState } from "react";
import { submitReset } from "../accountActions";
import { btnPrimary, errorText, input, label } from "./ui";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(submitReset, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="password" className={label}>New password (12 characters or more)</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required className={input} />
      </div>
      <div>
        <label htmlFor="confirm" className={label}>Repeat the new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} required className={input} />
      </div>
      {state?.error && <p role="alert" className={errorText}>{state.error}</p>}
      <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
