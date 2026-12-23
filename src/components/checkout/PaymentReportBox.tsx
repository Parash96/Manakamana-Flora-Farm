"use client";

import { useState } from "react";
import { t, type Lang } from "@/i18n/t";

type Phase = "idle" | "sending" | "done" | "limit";
type Err = "invalid" | "notEligible" | "error";

/** "Paid? Enter your eSewa transaction code": a claim for the owner to check; it never marks the order paid. */
export function PaymentReportBox({ lang, orderId, reported }: { lang: Lang; orderId: string; reported?: string }) {
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<Phase>(reported ? "done" : "idle");
  const [sent, setSent] = useState(reported ?? "");
  const [error, setError] = useState<Err | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (phase === "sending") return;
    setPhase("sending");
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment-report`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (res.ok) {
        const j = (await res.json().catch(() => ({}))) as { code?: string };
        setSent(j.code ?? code.replace(/\s+/g, "").toUpperCase());
        setPhase("done");
        return;
      }
      if (res.status === 429) {
        setPhase("limit");
        return;
      }
      setError(res.status === 400 ? "invalid" : res.status === 409 ? "notEligible" : "error");
    } catch {
      setError("error");
    }
    setPhase("idle");
  }

  const shell = "mt-6 rounded-[1.5rem] border border-cream/15 bg-cream/[0.04] p-5 md:p-6";
  if (phase === "limit") {
    return (
      <section className={shell} data-testid="payment-report-limit">
        <p role="alert" className="text-terracotta">
          {t("pay.report.limit", lang)}
        </p>
      </section>
    );
  }
  if (phase === "done") {
    return (
      <section className={shell} data-testid="payment-report-done" role="status">
        <p className="text-leaf">{t("pay.report.done", lang, { code: sent })}</p>
        <button
          type="button"
          onClick={() => {
            setCode("");
            setError(null);
            setPhase("idle");
          }}
          className="mt-3 inline-flex min-h-12 items-center text-sm text-cream/75 underline hover:text-cream"
        >
          {t("pay.report.resend", lang)}
        </button>
      </section>
    );
  }
  return (
    <form className={shell} onSubmit={submit} data-testid="payment-report-box">
      <label htmlFor="pay-report-code" className="block font-medium">
        {t("pay.report.label", lang)}
      </label>
      <div className="mt-3 flex flex-wrap gap-3">
        <input
          id="pay-report-code"
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          aria-invalid={error === "invalid" || undefined}
          aria-describedby={error ? "pay-report-error" : undefined}
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-cream/25 bg-transparent px-4 uppercase tracking-wide"
        />
        <button
          type="submit"
          disabled={phase === "sending" || code.trim() === ""}
          className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base hover:bg-[#d6825a] disabled:opacity-60"
        >
          {t("pay.report.button", lang)}
        </button>
      </div>
      {error ? (
        <p id="pay-report-error" role="alert" className="mt-3 text-sm text-terracotta">
          {t(error === "invalid" ? "pay.report.invalid" : error === "notEligible" ? "pay.report.notEligible" : "pay.report.error", lang)}
        </p>
      ) : null}
    </form>
  );
}
