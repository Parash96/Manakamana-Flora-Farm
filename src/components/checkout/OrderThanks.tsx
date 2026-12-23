"use client";

import Link from "next/link";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { isPermanentOrderId } from "@/lib/orderSession";
import { formatNpr } from "@/lib/money";
import type { ManualPay } from "@/lib/paymentMode";
import type { OrderView } from "@/lib/orderView";
import { ManualPayCard } from "./ManualPayCard";
import { PaymentReportBox } from "./PaymentReportBox";
import { PaymentBanner, type PaymentInfo, type PaymentQuery } from "./PaymentBanner";

const row = "flex items-baseline justify-between gap-4";

function Breakdown({ lang, order }: { lang: Lang; order: OrderView }) {
  const q = order.deliveryQuote;
  const total = order.subtotal + (q?.fee ?? 0);
  return (
    <section className="mt-6 rounded-[1.5rem] border border-cream/15 bg-cream/[0.04] p-5 md:p-6" data-testid="order-summary" aria-labelledby="order-summary-title">
      <h2 id="order-summary-title" className="font-heading text-xl">
        {t("pay.confirmed.items", lang)}
      </h2>
      <ul className="mt-3 space-y-2">
        {order.items.map((it, i) => (
          <li key={i} className={row}>
            <span className="min-w-0 break-words">
              {it.name} <span className="text-cream/65">({it.optionLabel})</span> <span className="tabular-nums">× {it.qty}</span>
            </span>
            <span className="shrink-0 tabular-nums">{formatNpr(it.lineTotal, lang)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 border-t border-cream/15 pt-4">
        <div className={row}>
          <dt className="text-cream/75">{t("pay.confirmed.subtotal", lang)}</dt>
          <dd className="tabular-nums">{formatNpr(order.subtotal, lang)}</dd>
        </div>
        {q ? (
          <div className={row} data-testid="order-delivery">
            <dt className="text-cream/75">
              {t("pay.confirmed.delivery", lang, { vehicle: t(`pay.confirmed.vehicle.${q.vehicle}`, lang), km: String(q.distanceKm) })}
            </dt>
            <dd className="tabular-nums">{formatNpr(q.fee, lang)}</dd>
          </div>
        ) : (
          <div className={row}>
            <dt className="text-cream/75">{t("pay.confirmed.deliveryTbc", lang)}</dt>
            <dd className="text-cream/75">{t("pay.confirmed.deliveryTbcNote", lang)}</dd>
          </div>
        )}
        <div className={`${row} text-lg font-semibold`}>
          <dt>{t("pay.confirmed.total", lang)}</dt>
          <dd className="tabular-nums" data-testid="order-total">
            {formatNpr(total, lang)}
          </dd>
        </div>
      </dl>
      {q?.reason ? <p className="mt-3 text-sm text-cream/65">{q.reason}</p> : null}
    </section>
  );
}

/**
 * The on-site "Order confirmed" screen. Only a server-issued id (MFF-YYYYMMDD-NNNN) is ever shown as
 * confirmed. Temporary ids from the offline fallback, or anything else, get the "can't confirm" message.
 * No WhatsApp is opened or offered to the customer here.
 */
export function OrderThanks({
  lang,
  id,
  payment = null,
  pay,
  phone,
  manual,
  order,
  report,
}: {
  lang: Lang;
  id: string;
  /** ?payment= from the URL (display hint only). */
  payment?: PaymentQuery | null;
  /** Payment facts read from the stored order on the server; undefined for non-eSewa orders. */
  pay?: PaymentInfo;
  /** The nursery's phone, from settings. */
  phone?: string;
  /** Manual-payment order (eSewa QR/ID, or a legacy bank transfer): the details to pay to, or "fallback" when the owner has none to show. */
  manual?: ManualPay | "fallback";
  /** Public view of the stored order (no customer contact details). */
  order?: OrderView;
  /** Set only when this browser may report an eSewa payment for this order; `reported` is the code already sent. */
  report?: { reported?: string };
}) {
  const known = isPermanentOrderId(id);

  if (!known) {
    return (
      <div className="max-w-2xl">
        <h1 className="display text-display-2">{t("order.unknownTitle", lang)}</h1>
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

  // The payment banner already carries a call link in its non-paid states.
  const bannerHasContact = !!pay && pay.status !== "paid" && payment !== null;
  const total = order ? order.subtotal + (order.deliveryQuote?.fee ?? 0) : 0;

  return (
    <div className="max-w-2xl">
      <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-leaf/15 px-4 py-1.5 text-sm font-medium text-leaf">{t("order.title", lang)}</p>
      <h1 className="display text-display-2">{t("checkout.thanks", lang)}</h1>
      <p className="mt-4 max-w-xl text-lg text-cream/85">{t("order.thankYou", lang)}</p>
      <div className="mt-8 rounded-[1.5rem] border border-cream/15 bg-cream/[0.04] p-5 md:p-6" data-testid="order-number">
        <p className="text-sm text-cream/70">{t("checkout.orderId", lang)}</p>
        <p className="mt-1 font-heading text-[clamp(1.5rem,7vw,2.25rem)] tracking-wide whitespace-nowrap tabular-nums">{id}</p>
        <p className="mt-2 text-sm text-cream/60">{t("order.keepId", lang)}</p>
      </div>
      {order ? <Breakdown lang={lang} order={order} /> : null}
      {manual && manual !== "fallback" ? <ManualPayCard lang={lang} id={id} amount={total} pay={manual} /> : null}
      {manual && manual !== "fallback" && report ? <PaymentReportBox lang={lang} orderId={id} reported={report.reported} /> : null}
      {manual === "fallback" ? (
        <p role="status" className="mt-6 rounded-[1.5rem] border border-cream/25 bg-cream/[0.05] p-5 text-cream/90 md:p-6" data-testid="manual-pay-fallback">
          {t("pay.manual.fallback", lang)}
        </p>
      ) : null}
      {order?.payment === "Cash on Delivery" ? (
        <section className="mt-6 rounded-[1.5rem] border border-leaf/50 bg-leaf/10 p-5 md:p-6" data-testid="cod-pay">
          <h2 className="font-heading text-xl text-leaf">{t("pay.confirmed.codTitle", lang)}</h2>
          <p className="mt-2 text-cream/90">{t("pay.confirmed.codBody", lang, { amount: formatNpr(total, lang) })}</p>
        </section>
      ) : null}
      {pay ? <PaymentBanner lang={lang} id={id} query={payment} info={pay} phone={phone} /> : null}
      <div className="mt-6 text-cream/80">
        <p>{t("pay.confirmed.questions", lang)}</p>
        {phone && !bannerHasContact ? (
          <a href={`tel:${phone}`} className="mt-1 inline-flex min-h-12 items-center text-leaf hover:underline" data-testid="nursery-phone">
            {t("pay.callUs", lang, { phone })}
          </a>
        ) : null}
      </div>
      <Link href={localePath(lang, "/shop")} className="mt-10 inline-flex min-h-12 items-center text-leaf hover:underline">
        {t("order.continue", lang)}
      </Link>
    </div>
  );
}
