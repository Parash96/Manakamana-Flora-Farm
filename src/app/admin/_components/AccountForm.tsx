"use client";

import { useActionState } from "react";
import { saveAccount } from "../accountActions";
import { btnPrimary, card, errorText, input, label, okText } from "./ui";

export function AccountForm({ username, email }: { username: string; email: string }) {
  const [state, action, pending] = useActionState(saveAccount, undefined);
  return (
    <form action={action} className={`${card} space-y-4`}>
      <div>
        <h2 className="text-xl font-semibold">Account</h2>
        <p className="text-sm text-base/70">Your sign-in name and the email that receives password reset links.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="acc-username" className={label}>Username</label>
          <input id="acc-username" name="username" defaultValue={username} autoComplete="username" autoCapitalize="none" spellCheck={false} required className={input} />
        </div>
        <div>
          <label htmlFor="acc-email" className={label}>Email</label>
          <input id="acc-email" name="email" type="email" defaultValue={email} autoComplete="email" required className={input} />
        </div>
        <div>
          <label htmlFor="acc-new" className={label}>New password (optional, 12+ characters)</label>
          <input id="acc-new" name="newPassword" type="password" autoComplete="new-password" className={input} />
        </div>
        <div>
          <label htmlFor="acc-confirm" className={label}>Repeat the new password</label>
          <input id="acc-confirm" name="confirm" type="password" autoComplete="new-password" className={input} />
        </div>
      </div>
      <div>
        <label htmlFor="acc-current" className={label}>Current password (required to save)</label>
        <input id="acc-current" name="currentPassword" type="password" autoComplete="current-password" required className={input} />
      </div>
      {state?.error && <p role="alert" className={errorText}>{state.error}</p>}
      {state?.saved && <p role="status" className={okText}>Account saved.</p>}
      <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save account"}</button>
    </form>
  );
}
