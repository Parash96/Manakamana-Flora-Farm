"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { submitToEsewa } from "@/lib/esewaClient";
import { goToKhalti } from "@/lib/khaltiClient";
import { WhatsAppGlyph } from "../icons";

export type PaymentQuery = "success" | "failed" | "pending" | "unavailable";

/** What the SERVER knows about this order's payment. The query string alone never shows a "paid" claim. */
export interface PaymentInfo {
  status?: "pending" | "paid" | "failed";
  refId?: string;
  env?: "test" | "live";
  /** Which online method the order uses; eSewa when absent. */
  method?: "eSewa" | "Khalti";
}

const box = "mt-6 rounded-[1.5rem] border p-5 md:p-6";
const btn =
  "mt-4 inline-flex min-h-12 items-center justify-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70";

export function PaymentBanner({
  lang,
  id,
  query,
  info,
  wa,
  phone,
}: {
  lang: Lang;
  id: string;
  query: PaymentQuery | null;
  info: PaymentInfo;
  wa: string | null;
  phone?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"retry" | "wait" | "limit" | null>(null);
  const khalti = info.method === "Khalti";

  async function retry() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(khalti ? "/api/payments/khalti/start" : "/api/payments/esewa/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: id }),
      });
      const body = (await res.json()) as { paid?: boolean; pending?: boolean; action?: unknown; fields?: unknown; paymentUrl?: unknown };
      if (res.status === 409) {
        setError("limit");
        setBusy(false);
        return;
      }
      if (res.ok && body.pending) {
        setError("wait");
        setBusy(false);
        return;
      }
      if (res.ok && body.paid) {
        router.replace(localePath(lang, `/order/${id}?payment=success`));
        router.refresh();
        setBusy(false);
        return;
      }
      if (res.ok && khalti && goToKhalti(body.paymentUrl)) return; // leaving for Khalti
      if (res.ok && !khalti && submitToEsewa({ action: body.action, fields: body.fields })) return; // leaving for eSewa
    } catch {
      /* fall through to the error message */
    }
    setError("retry");
    setBusy(false);
  }

  const contact = (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#25D366] px-6 font-semibold text-[#08210f] transition-transform active:scale-[0.98]"
        >
          <WhatsAppGlyph width={22} height={22} />
          {t("order.sendWa", lang)}
        </a>
      ) : null}
      {phone ? (
        <a href={`tel:${phone}`} className="inline-flex min-h-12 items-center text-leaf hover:underline">
          {t("pay.callUs", lang, { phone })}
        </a>
      ) : null}
    </div>
  );

  if (info.status === "paid") {
    return (
      <div role="status" className={`${box} border-leaf/50 bg-leaf/10`} data-testid="pay-banner-paid">
        <p className="font-heading text-xl text-leaf">
          {t(khalti ? "pay.paidTitleKhalti" : "pay.paidTitle", lang)}
          {info.env === "test" ? " (TEST)" : ""}
        </p>
        {info.refId ? <p className="mt-1.5 text-cream/85">{t(khalti ? "pay.paidRefKhalti" : "pay.paidRef", lang, { ref: info.refId })}</p> : null}
      </div>
    );
  }

  if (query === "failed") {
    return (
      <div role="alert" className={`${box} border-terracotta/60 bg-terracotta/10`} data-testid="pay-banner-failed">
        <p className="font-heading text-xl">{t(khalti ? "pay.failedTitleKhalti" : "pay.failedTitle", lang)}</p>
        <p className="mt-1.5 text-cream/90">{t("pay.failedBody", lang)}</p>
        <button type="button" onClick={retry} disabled={busy} className={btn}>
          {busy ? t(khalti ? "checkout.redirectingKhalti" : "checkout.redirectingEsewa", lang) : t(khalti ? "pay.retryKhalti" : "pay.retry", lang)}
        </button>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-terracotta">
            {t(error === "wait" ? "pay.retryWait" : error === "limit" ? "pay.retryLimit" : "pay.retryError", lang)}
          </p>
        ) : null}
        {contact}
      </div>
    );
  }

  if (query === "pending" || query === "success") {
    // "success" in the URL but the server has no payment on record yet: never claim paid.
    return (
      <div role="status" className={`${box} border-cream/25 bg-cream/[0.05]`} data-testid="pay-banner-pending">
        <p className="font-heading text-xl">{t("pay.pendingTitle", lang)}</p>
        <p className="mt-1.5 text-cream/85">{t("pay.pendingBody", lang)}</p>
        {contact}
      </div>
    );
  }

  if (query === "unavailable") {
    return (
      <div role="status" className={`${box} border-terracotta/60 bg-terracotta/10`} data-testid="pay-banner-unavailable">
        <p className="font-heading text-xl">{t(khalti ? "pay.unavailableTitleKhalti" : "pay.unavailableTitle", lang)}</p>
        <p className="mt-1.5 text-cream/90">{t("pay.unavailableBody", lang)}</p>
        {contact}
      </div>
    );
  }
  return null;
}
