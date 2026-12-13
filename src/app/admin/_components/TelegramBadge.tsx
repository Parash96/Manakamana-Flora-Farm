"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { retryTelegram } from "../actions";
import { explainFailure } from "../_lib/failure";

/** Red "Telegram not sent" marker with a retry that resends every unsent alert. */
export function TelegramBadge() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<ReactNode>(null);

  async function retry() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await retryTelegram();
      setMsg(r.failed ? `Sent ${r.sent}, ${r.failed} still failing` : `Sent ${r.sent}`);
      router.refresh();
    } catch (e) {
      setMsg(await explainFailure(e, "Retry failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-semibold text-red-800">Telegram not sent</span>
      <button type="button" onClick={retry} disabled={busy} className="min-h-11 rounded-xl border border-red-700/40 px-4 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60">
        {busy ? "Retrying…" : "Retry"}
      </button>
      {msg && <span role="status" className="text-sm text-base/80">{msg}</span>}
    </div>
  );
}
