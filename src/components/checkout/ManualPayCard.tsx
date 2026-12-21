"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { formatNpr } from "@/lib/money";
import { copyText } from "@/lib/copyText";
import type { ManualPay } from "@/lib/paymentMode";
import { lockScroll, unlockScroll } from "@/motion/scrollLock";
import { useFocusTrap } from "../useFocusTrap";
import { CloseIcon } from "../icons";

const rowKey = (key: ManualPay["rows"][number]["key"]): DictKey =>
  key === "id" ? "pay.manual.row.idEsewa" : (`pay.manual.row.${key}` as DictKey);

function QrDialog({ src, alt, lang, onClose }: { src: string; alt: string; lang: Lang; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  useFocusTrap(panel, true, onClose, closeBtn);
  useEffect(() => {
    lockScroll();
    return unlockScroll;
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={alt} className="relative max-h-full w-full max-w-md rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="mx-auto max-h-[80vh] w-full object-contain" />
        <button
          ref={closeBtn}
          type="button"
          onClick={onClose}
          aria-label={t("pay.manual.qr.close", lang)}
          className="absolute -top-3 -right-3 inline-flex size-11 items-center justify-center rounded-full bg-terracotta text-base shadow-lg"
        >
          <CloseIcon width={20} height={20} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Our own bank (mobile banking QR) / eSewa details for a customer who pays by hand. The owner confirms receipt and marks the order paid. */
export function ManualPayCard({ lang, id, amount, pay }: { lang: Lang; id: string; amount: number; pay: ManualPay }) {
  const [copied, setCopied] = useState<"" | "failed" | ManualPay["rows"][number]["key"]>("");
  const [zoom, setZoom] = useState(false);
  const qrBtn = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(key: ManualPay["rows"][number]["key"], value: string) {
    const ok = await copyText(value);
    setCopied(ok ? key : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(""), 2500);
  }
  const closeZoom = () => {
    setZoom(false);
    qrBtn.current?.focus({ preventScroll: true });
  };
  const alt = t(`pay.manual.qr.${pay.method === "Bank Transfer" ? "bank" : pay.method}` as DictKey, lang);
  const title = t(`pay.manual.title.${pay.method === "Bank Transfer" ? "bank" : pay.method}` as DictKey, lang);

  return (
    <section className="mt-6 rounded-[1.5rem] border border-leaf/50 bg-leaf/10 p-5 md:p-6" data-testid="manual-pay" aria-labelledby="manual-pay-title">
      <h2 id="manual-pay-title" className="font-heading text-xl text-leaf">
        {title}
      </h2>
      <p className="mt-2 text-cream/90">{t("pay.manual.amount", lang, { amount: formatNpr(amount, lang) })}</p>

      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
        <dl className="min-w-0 flex-1 space-y-3">
          {pay.rows.map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <dt className="text-sm text-cream/65">{t(rowKey(r.key), lang)}</dt>
                <dd className="font-medium break-words text-cream tabular-nums select-all">{r.value}</dd>
              </div>
              {r.copy ? (
                <button
                  type="button"
                  onClick={() => copy(r.key, r.value)}
                  aria-label={t("pay.manual.copyLabel", lang, { what: t(rowKey(r.key), lang) })}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-cream/30 px-4 text-sm font-medium transition-colors active:scale-[0.98] [@media(hover:hover)]:hover:border-leaf [@media(hover:hover)]:hover:text-leaf"
                >
                  {copied === r.key ? t("pay.manual.copied", lang) : t("pay.manual.copy", lang)}
                </button>
              ) : null}
            </div>
          ))}
        </dl>
        {pay.qrUrl ? (
          <div className="shrink-0">
            {pay.method === "Bank Transfer" ? <p className="mb-1.5 max-w-44 text-sm text-cream/85">{t("pay.manual.bankHint", lang)}</p> : null}
            <button
              ref={qrBtn}
              type="button"
              onClick={() => setZoom(true)}
              aria-label={t("pay.manual.qr.enlarge", lang)}
              className="block cursor-zoom-in rounded-2xl bg-white p-2 transition-transform active:scale-[0.98]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pay.qrUrl} alt={alt} width={176} height={176} loading="lazy" className="size-44 object-contain" />
            </button>
            <p className="mt-1.5 max-w-44 text-xs text-cream/60">{t("pay.manual.qr.enlarge", lang)}</p>
            {pay.method === "eSewa" ? (
              <>
                {/* Same-origin route with Content-Disposition: attachment (the stored image may be cross-origin, where `download` is ignored). */}
                <a
                  href="/api/esewa-qr"
                  download="esewa-qr.png"
                  data-testid="qr-download"
                  className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-base transition-colors hover:bg-[#d6825a] active:scale-[0.98]"
                >
                  {t("pay.manual.qr.download", lang)}
                </a>
                <p className="mt-1.5 max-w-44 text-xs text-cream/60">{t("pay.manual.qr.saveHint", lang)}</p>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-sm text-terracotta">
        {copied === "failed" ? t("pay.manual.copyFailed", lang) : copied ? <span className="sr-only">{t("pay.manual.copied", lang)}</span> : ""}
      </p>
      <p className="mt-1 text-cream/90">{t("pay.manual.remark", lang, { id })}</p>
      {zoom && pay.qrUrl ? <QrDialog src={pay.qrUrl} alt={alt} lang={lang} onClose={closeZoom} /> : null}
    </section>
  );
}
