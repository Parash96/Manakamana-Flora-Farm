"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { openUrl } from "@/lib/openUrl";
import { consumeAuto, isPermanentOrderId, loadHandoff } from "@/lib/orderSession";
import { WhatsAppGlyph } from "../icons";
import type { ManualPay } from "@/lib/paymentMode";
import { ManualPayCard } from "./ManualPayCard";
import { PaymentBanner, type PaymentInfo, type PaymentQuery } from "./PaymentBanner";

/**
 * Only a server-issued id (MFF-YYYYMMDD-NNNN) is ever shown as "received". Temporary ids from the
 * offline fallback, or anything else, get the "can't confirm" message instead.
 */
export function OrderThanks({
  lang,
  id,
  payment = null,
  pay,
  phone,
  manual,
  subtotal = 0,
}: {
  lang: Lang;
  id: string;
  /** ?payment= from the URL (display hint only). */
  payment?: PaymentQuery | null;
  /** Payment facts read from the stored order on the server; undefined for non-eSewa orders. */
  pay?: PaymentInfo;
  phone?: string;
  /** Manual-payment order (bank transfer, or eSewa / Khalti without a gateway): the details to pay to, or "fallback" when the owner has none to show. */
  manual?: ManualPay | "fallback";
  subtotal?: number;
}) {
  const known = isPermanentOrderId(id);
  const [wa, setWa] = useState<string | null>(null);

  useEffect(() => {
    if (!known) return;
    const h = loadHandoff(id);
    setWa(h?.waUrl ?? null);
    if (h?.waUrl && h.auto) {
      consumeAuto(id); // once only, so Back/refresh never re-opens WhatsApp
      openUrl(h.waUrl);
    }
  }, [id, known]);

  if (!known) {
    return (
      <div className="max-w-2xl">
        <h1 className="font-heading text-[clamp(2.2rem,5vw,3.5rem)] leading-[1.05]">{t("order.unknownTitle", lang)}</h1>
        <p className="mt-4 text-lg text-cream/80">{t("order.unknownBody", lang)}</p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link href={localePath(lang, "/cart")} className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-7 font-semibold text-base hover:bg-[#d6825a]">
            {t("nav.cart", lang)}
          </Link>
          <Link href={localePath(lang, "/shop")} className="inline-flex min-h-12 items-center px-2 text-leaf hover:underline">
            {t("order.continue", lang)}
          </Link>
        </div>
      </div>
    );
  }

  const bannerHasContact = !!pay && pay.status !== "paid" && payment !== null;

  return (
    <div className="max-w-2xl">
      <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-leaf/15 px-4 py-1.5 text-sm font-medium text-leaf">{t("order.title", lang)}</p>
      <h1 className="font-heading text-[clamp(2.2rem,5vw,3.5rem)] leading-[1.08]">{t("checkout.thanks", lang)}</h1>
      <p className="mt-4 max-w-xl text-lg text-cream/85">{t("order.thankYou", lang)}</p>
      <div className="mt-8 rounded-[1.5rem] border border-cream/15 bg-cream/[0.04] p-5 md:p-6">
        <p className="text-sm text-cream/70">{t("checkout.orderId", lang)}</p>
        <p className="mt-1 font-heading text-3xl tracking-wide break-all tabular-nums">{id}</p>
        <p className="mt-2 text-sm text-cream/60">{t("order.keepId", lang)}</p>
      </div>
      {manual && manual !== "fallback" ? <ManualPayCard lang={lang} id={id} subtotal={subtotal} pay={manual} /> : null}
      {manual === "fallback" ? (
        <p role="status" className="mt-6 rounded-[1.5rem] border border-cream/25 bg-cream/[0.05] p-5 text-cream/90 md:p-6" data-testid="manual-pay-fallback">
          {t("pay.manual.fallback", lang)}
        </p>
      ) : null}
      {pay ? <PaymentBanner lang={lang} id={id} query={payment} info={pay} wa={wa} phone={phone} /> : null}
      {wa && !bannerHasContact ? (
        <div className="mt-6">
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#25D366] px-7 font-semibold text-[#08210f] transition-transform active:scale-[0.98]"
          >
            <WhatsAppGlyph width={22} height={22} />
            {t("order.sendWa", lang)}
          </a>
          <p className="mt-2 text-sm text-cream/60">{t("order.waNote", lang)}</p>
        </div>
      ) : null}
      <Link href={localePath(lang, "/shop")} className="mt-10 inline-flex min-h-12 items-center text-leaf hover:underline">
        {t("order.continue", lang)}
      </Link>
    </div>
  );
}
